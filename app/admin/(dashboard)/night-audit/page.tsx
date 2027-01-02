import { bookingStatusLabel } from "@/lib/bookingStatusLabel";
import NightAuditRowActions from "@/components/admin/NightAuditRowActions";
import Link from "next/link";
import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeast } from "@/lib/rbac";
import { describeOverdue, describeUnpaidNights, parseNightAuditDateParam } from "@/lib/nightAudit";
import StatCard from "@/components/admin/StatCard";
import OwesBadge from "@/components/admin/OwesBadge";
import NightAuditCloseForm from "@/components/admin/NightAuditCloseForm";
import type { NightAudit, NightAuditBooking, OpenBookingOrder } from "@/lib/types";
import { formatDateRange, formatDate } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { orderNumberLabel } from "@/lib/posOrders";

export const metadata = { title: "Night audit" };

// The front desk's once-a-day review: who should have arrived or left and didn't, the day's room
// figures, and a "Close day" receipt. GET /night-audit and POST /night-audit/close are CASHIER+ -
// routine daily work, not a MANAGER+ report. A row has its quick answer (NightAuditRowActions) and
// links to the booking for everything else.
//
// With no ?date= the server picks today (hotel-local), so this page never has to work out "today"
// itself; the date picker below just navigates to ?date=.
export default async function NightAuditPage(props: { searchParams: Promise<{ date?: string }> }) {
  const searchParams = await props.searchParams;
  await requireRoleAtLeast("CASHIER");

  const date = parseNightAuditDateParam(searchParams.date);
  const audit = await backendJson<NightAudit>(date ? `/night-audit?date=${date}` : "/night-audit", { auth: true });
  const snapshot = audit.snapshot;

  return (
    <div className="max-w-4xl">
      <div className="mb-8">
        <p className="eyebrow text-sea mb-2">Front desk</p>
        <h1 className="font-display italic text-3xl">Night audit</h1>
        <p className="text-sm text-cream/60 mt-3">
          Review the day before closing it: guests who should have arrived or left and haven&apos;t, and the day&apos;s room
          figures. Lists show what is still unresolved now, including anything left over from earlier days.
        </p>
      </div>

      <form method="get" className="flex items-end gap-3 mb-8">
        <div>
          <label htmlFor="night-audit-date" className="eyebrow text-cream/60 block mb-1">Date</label>
          <input
            id="night-audit-date"
            type="date"
            name="date"
            defaultValue={audit.date}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
          />
        </div>
        <button type="submit" className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm">
          View
        </button>
        {date && (
          <Link href="/admin/night-audit" className="text-sm text-cream/60 hover:text-coral py-2">
            Today
          </Link>
        )}
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatCard
          label="Room-nights sold"
          value={String(snapshot.roomNightsSold)}
          sublabel={`of ${snapshot.roomNightsAvailable} available${audit.blockedRooms > 0 ? ` · ${audit.blockedRooms} out of service` : ""}`}
        />
        <StatCard label="Occupancy" value={snapshot.occupancyPercent === null ? "—" : `${snapshot.occupancyPercent}%`} />
        <StatCard
          label="Room revenue"
          value={`${formatBaht(snapshot.roomRevenue)}`}
          sublabel="Agreed room price for this night, not money collected"
        />
      </div>

      <BookingList
        title="Missed arrivals"
        empty="No expected guest is overdue to arrive."
        hint="Still expected, with a check-in on or before this date. Check the guest in, or mark them no-show from the booking."
        bookings={audit.missedArrivals}
        dueDate={(b) => b.checkIn}
        reviewedDate={audit.date}
        actions={{ checkIn: true, noShow: true }}
      />
      <BookingList
        title="Not arrived — mark no-show or cancel"
        empty="No past booking is waiting to be settled."
        hint="The dates have passed and the guest never checked in, and can't be checked in as the booking stands. The room is not counted as owed. Mark each one no-show here, or open the booking to cancel it (if the guest is still coming, change its dates first, then check in). If the guest was here and nobody pressed Check in, a manager opens the booking and presses Guest did stay. Any other charges on it are still listed under Unpaid balances."
        bookings={audit.notArrived}
        dueDate={(b) => b.checkOut}
        reviewedDate={audit.date}
        actions={{ checkIn: false, noShow: true }}
      />
      <BookingList
        title="Missed departures"
        empty="No checked-in guest is past their check-out."
        hint="Still checked in, with a check-out on or before this date - the room stays held for them until they're checked out. Check the guest out here, or open the booking and extend the stay if they're staying on. “Overstaying” counts the nights past check-out; they are charged to the booking at the room type's price for each date and are in its balance (Unpaid balances once the guest has left). Extending the stay over them turns them into ordinary nights of the booking."
        bookings={audit.missedDepartures}
        dueDate={(b) => b.checkOut}
        reviewedDate={audit.date}
        actions={{ checkIn: false, noShow: false, checkOut: true }}
      />
      <UnpaidBalances bookings={audit.unpaidBalances} />
      <UnpaidOrders orders={audit.unpaidOrders ?? []} />

      <NightAuditCloseForm key={audit.date} date={audit.date} initialClosure={audit.closure} />
    </div>
  );
}

// Stays that are over - checked out, past their check-out and not in the house, or cancelled - that
// still owe money, whatever the booking's status says. The balance is the server's (the folio's single
// balance); a PAID/CHECKED_OUT label above a debt used to hide exactly these.
function UnpaidBalances({ bookings }: { bookings: NightAuditBooking[] }) {
  return (
    <section className="mb-8">
      <h2 className="font-display italic text-xl mb-1">
        Unpaid balances <span className="text-cream/40 not-italic text-base">({bookings.length})</span>
      </h2>
      <p className="text-xs text-cream/40 mb-3">
        Bookings whose stay is over (checked out, past check-out, or cancelled with charges) and that still owe money, whatever their
        status. Open the booking to record the payment in its folio.
      </p>
      {bookings.length === 0 ? (
        <p className="text-sm text-cream/60">No finished stay has money outstanding.</p>
      ) : (
        <ul className="divide-y divide-cream/10 border border-cream/10 rounded-xl">
          {bookings.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0">
                <Link href={`/admin/bookings/${b.id}`} className="text-cream hover:text-coral transition-colors font-medium">
                  {b.guestName}
                </Link>
                <p className="text-xs text-cream/50">
                  {b.roomName}
                  {b.roomUnitLabel ? ` · ${b.roomUnitLabel}` : " · no room assigned"} · {formatDateRange(b.checkIn, b.checkOut)} ·{" "}
                  {bookingStatusLabel(b.status)}, {b.occupancyStatus.replace("_", " ").toLowerCase()}
                </p>
              </div>
              <OwesBadge balanceDue={b.balanceDue} settlement={b.settlement} status={b.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Room service or a spa bill nobody closed before the guest left. It is on no folio, so Unpaid balances can't show it.
// Nothing at all when there are none.
function UnpaidOrders({ orders }: { orders: OpenBookingOrder[] }) {
  if (orders.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="font-display italic text-xl mb-1">
        Open orders of guests not in the house <span className="text-cream/40 not-italic text-base">({orders.length})</span>
      </h2>
      <p className="text-xs text-cream/40 mb-3">
        Not paid and not on any folio, and they can no longer be charged to the room. Open the order to take the payment, or ask a manager to
        cancel it.
      </p>
      <ul className="divide-y divide-cream/10 border border-cream/10 rounded-xl">
        {orders.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div className="min-w-0">
              <Link href={`/admin/pos/orders/${o.id}`} className="text-cream hover:text-coral transition-colors font-medium">
                Order {orderNumberLabel(o)}
              </Link>
              <p className="text-xs text-cream/50">
                <Link href={`/admin/bookings/${o.bookingId}`} className="hover:text-coral transition-colors">
                  {o.guestName}
                </Link>
              </p>
            </div>
            <span className="text-amber-400">{formatBaht(o.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BookingList({
  title,
  empty,
  hint,
  bookings,
  dueDate,
  reviewedDate,
  actions,
}: {
  title: string;
  empty: string;
  hint: string;
  bookings: NightAuditBooking[];
  dueDate: (b: NightAuditBooking) => string;
  reviewedDate: string;
  // Quick answers on the row itself (a missed arrival is checked in or marked no-show without opening the booking).
  actions?: { checkIn: boolean; noShow: boolean; checkOut?: boolean };
}) {
  return (
    <section className="mb-8">
      <h2 className="font-display italic text-xl mb-1">
        {title} <span className="text-cream/40 not-italic text-base">({bookings.length})</span>
      </h2>
      <p className="text-xs text-cream/40 mb-3">{hint}</p>
      {bookings.length === 0 ? (
        <p className="text-sm text-cream/60">{empty}</p>
      ) : (
        <ul className="divide-y divide-cream/10 border border-cream/10 rounded-xl">
          {bookings.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="min-w-0">
                <Link href={`/admin/bookings/${b.id}`} className="text-cream hover:text-coral transition-colors font-medium">
                  {b.guestName}
                </Link>
                <p className="text-xs text-cream/50">
                  {b.roomName}
                  {b.roomUnitLabel ? ` · ${b.roomUnitLabel}` : " · no room assigned"} · {formatDateRange(b.checkIn, b.checkOut)}
                </p>
                {/* Where a check-in would be offered but the server would refuse it: its reason, and the way out. */}
                {actions?.checkIn && b.checkInRoomNeeded && (
                  <p className="text-xs text-amber-400 mt-1">
                    {b.checkInRoomNeeded.reason}{" "}
                    <Link href={`/admin/bookings/${b.id}`} className="underline underline-offset-2">
                      Assign the room
                    </Link>
                  </p>
                )}
                {actions?.checkIn && b.checkInClosedReason && (
                  <p className="text-xs text-amber-400 mt-1">
                    {b.checkInClosedReason}{" "}
                    <Link href={`/admin/bookings/${b.id}#stay-dates`} className="underline underline-offset-2">
                      Change the dates
                    </Link>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {describeUnpaidNights(b.unpaidOverstayNights, b.overstayIncludesTonight) && (
                  <span
                    className="rounded-full px-2.5 py-1 text-xs bg-amber-400/15 text-amber-400 whitespace-nowrap"
                    title={`Nights from check-out through ${formatDate(reviewedDate)} charged to the booking at the room price`}
                  >
                    {describeUnpaidNights(b.unpaidOverstayNights, b.overstayIncludesTonight)}
                    {b.unpaidOverstayValue && ` · ${formatBaht(b.unpaidOverstayValue)}`}
                  </span>
                )}
                {/* The overstay chip already says how long; "N days overdue" beside it was the same stay counted differently. */}
                {!describeUnpaidNights(b.unpaidOverstayNights, b.overstayIncludesTonight) && (
                  <span className="text-xs text-amber-400">{describeOverdue(dueDate(b), reviewedDate)}</span>
                )}
                {actions && (
                  <NightAuditRowActions
                    bookingId={b.id}
                    guestName={b.guestName}
                    // Today's room, as check-in needs it - the label above is the reviewed night's.
                    roomNeededReason={b.checkInRoomNeeded?.reason ?? null}
                    canCheckIn={actions.checkIn && b.occupancyStatus === "EXPECTED" && !b.checkInClosedReason}
                    canMarkNoShow={actions.noShow && b.occupancyStatus === "EXPECTED"}
                    checkOut={actions.checkOut && b.occupancyStatus === "CHECKED_IN" ? b.checkOut : null}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
