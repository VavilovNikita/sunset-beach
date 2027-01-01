import SubpageBackLink from "@/components/admin/SubpageBackLink";
import { bookingNumber } from "@/lib/bookingNumber";
import { bookingStatusLabel } from "@/lib/bookingStatusLabel";
import { overstayFolioLabel } from "@/lib/overstay";
import { describeAuditEntry } from "@/lib/auditDisplay";
import Link from "next/link";
import { notFound } from "next/navigation";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { requireRoleAtLeast, hasRoleAtLeast } from "@/lib/rbac";
import BookingNotes from "@/components/admin/BookingNotes";
import BookingStatusForm from "@/components/admin/BookingStatusForm";
import BookingOccupancyPanel from "@/components/admin/BookingOccupancyPanel";
import BookingScheduleForm from "@/components/admin/BookingScheduleForm";
import BookingRoomsCard from "@/components/admin/BookingRoomsCard";
import { sortUnitsByLabel } from "@/lib/sortRooms";
import FolioPaymentPanel from "@/components/admin/FolioPaymentPanel";
import OwesBadge from "@/components/admin/OwesBadge";
import BookingGuestLinkSection from "@/components/admin/BookingGuestLinkSection";
import { BOOKING_PURPOSE_LABELS, formatPartySize } from "@/lib/bookingPurpose";
import { formatBreakfast } from "@/lib/bookingBreakfast";
import { BOOKING_CHANNEL_LABELS, bookingOriginNote } from "@/lib/bookingChannel";
import { currentSegment, roomStops } from "@/lib/bookingRooms";
import { STAY_TOTAL_HINT, STAY_TOTAL_LABEL } from "@/lib/bookingList";
import { formatDateRange, formatTimestamp, formatTimestampDate } from "@/lib/formatDate";
import type { AuditLogPage, Booking, RoomUnit } from "@/lib/types";
import type { BookingPosOrder, Folio, FolioPayment } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";
import { recordTitle } from "@/lib/pageTitle";

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return recordTitle<Booking>(`/bookings/${id}`, (b) => `Booking - ${b.guestName}`, "Booking");
}

export default async function AdminBookingDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  // GET /bookings/{id} is CASHIER+ on the backend — guard the whole page
  // rather than let a WAITER's fetch below throw an uncaught 403.
  const user = await requireRoleAtLeast("CASHIER");

  let booking: Booking;
  try {
    booking = await backendJson<Booking>(`/bookings/${params.id}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }

  // /bookings/{id}/pos-orders already resolves item names server-side, so
  // this section doesn't need a /menu fetch to join menuItemId -> name. This and the other side
  // reads below are null when they failed, and the page says so where they belong: an empty list
  // would read as "nothing was charged / paid".
  const posOrders = await backendJsonOrDefault<BookingPosOrder[] | null>(`/bookings/${params.id}/pos-orders`, null, { auth: true });

  // Changing dates and the room unit is CASHIER+, and so is knowing the rooms to pick from (GET /room-units is
  // WAITER+). The "Room unit" field changes today's segment, so the list is of that segment's room type.
  const canEditSchedule = !!user && hasRoleAtLeast(user.role, "CASHIER");
  const canManage = !!user && hasRoleAtLeast(user.role, "MANAGER");
  const unitRoomId = (currentSegment(booking) ?? booking.segments[booking.segments.length - 1])?.roomId ?? booking.roomId;
  const roomUnits = canEditSchedule
    ? await backendJsonOrDefault<RoomUnit[] | null>(`/room-units?roomId=${unitRoomId}`, null, { auth: true })
    : [];
  const assignableUnits = roomUnits && sortUnitsByLabel(roomUnits.filter((u) => u.isActive));

  // GET /audit-log is MANAGER+.
  const auditLog = canManage
    ? await backendJsonOrDefault<AuditLogPage | null>(`/audit-log?entityType=BOOKING&entityId=${booking.id}&pageSize=50`, null, { auth: true })
    : null;

  // Read-only — this doesn't write anything back to paymentNote or the
  // booking status. It's what front desk reads off at checkout, so a failed
  // fetch has to say so explicitly rather than rendering as if there were
  // simply nothing to show (see folioFailed below) — `roomChargeCount: 0`
  // is a legitimate, successfully-loaded answer and must look different
  // from "we don't know".
  let folio: Folio | null = null;
  let folioFailed = false;
  try {
    folio = await backendJson<Folio>(`/bookings/${params.id}/folio`, { auth: true });
  } catch {
    folioFailed = true;
  }

  // Only fetched when the folio itself loaded - without a known balanceDue there's no safe
  // "amount owed" to cap a new payment at, so FolioPaymentPanel isn't rendered either way.
  const folioPayments = folio
    ? await backendJsonOrDefault<FolioPayment[] | null>(`/bookings/${params.id}/folio-payments`, null, { auth: true })
    : [];

  return (
    <div>
      <SubpageBackLink href="/admin/bookings" label="Bookings" />
      <p className="eyebrow text-sea mb-2">Reservation <span className="normal-case tracking-normal text-cream/60">{bookingNumber(booking.id)}</span></p>
      <div className="flex flex-wrap items-center gap-3 mb-8">
        <h1 className="font-display italic text-3xl">{booking.guestName}</h1>
        <span className="rounded-full px-2.5 py-1 text-xs bg-cream/10 text-cream/80">{bookingStatusLabel(booking.status)}</span>
        <OwesBadge balanceDue={booking.balanceDue} owes={booking.owes} settlement={booking.settlement} status={booking.status} creditBalance={folio?.creditBalance ?? booking.creditBalance} />
      </div>

      {/* Cancelling cleaned up the guest's spa, but anything already paid is left for a person
          (refund, then cancel the appointment) - the server keeps saying so until it's dealt with. */}
      {booking.warning && (
        <p role="alert" className="mb-6 max-w-3xl text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-4 py-3">
          {booking.warning}
        </p>
      )}

      {/* Two columns of cards: the details and the status form on the left, the stay/dates/rooms on the right -
          the status form used to be the tail of the right column, which left the left one empty under a short list. */}
      <div className="grid md:grid-cols-2 gap-6 items-start">
        <div className="space-y-6">
        <div className="space-y-2 text-sm bg-ink2/40 border border-cream/10 rounded-xl p-5">
          {/* From the segments, not booking.room: that's only the *last* segment's type (where the
              guest ends up), which made a relocated stay read as if it had all been in that room -
              see lib/bookingRooms.ts. */}
          {booking.segments.length > 1 ? (
            <div>
              <span className="text-cream/40">Rooms:</span>
              <ul className="mt-1 space-y-0.5">
                {booking.segments.map((segment) => (
                  <li key={segment.id}>
                    {segment.room.name}
                    {segment.roomUnit ? ` — ${segment.roomUnit.label}` : " (no room assigned)"}
                    <span className="text-cream/40"> · {formatDateRange(segment.checkIn, segment.checkOut)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>
              <span className="text-cream/40">Room:</span> {roomStops(booking.segments)[0]?.roomTypeName ?? booking.room.name}
              {booking.roomUnit ? ` — ${booking.roomUnit.label}` : ""}
            </p>
          )}
          <p>
            <span className="text-cream/40">Dates:</span> {formatDateRange(booking.checkIn, booking.checkOut)}
          </p>
          <p>
            <span className="text-cream/40">Email:</span>{" "}
            {booking.guestEmail ? (
              booking.guestEmail
            ) : booking.guest?.email ? (
              // The booking's own snapshot is empty (a walk-in typed in without one) but its linked
              // guest card has an address - that's where guest emails now go (the backend's
              // EmailService#guestEmailFor), so show it, marked as coming from the card.
              <>
                {booking.guest.email} <span className="text-cream/40">(from guest card)</span>
              </>
            ) : (
              <span className="text-cream/40">none</span>
            )}
          </p>
          <p>
            <span className="text-cream/40">Phone:</span>{" "}
            {booking.guestPhone || booking.guest?.phone || <span className="text-cream/40">none</span>}
          </p>
          <p>
            <span className="text-cream/40">Channel:</span> {BOOKING_CHANNEL_LABELS[booking.channel]}
            {bookingOriginNote(booking) && <span className="text-cream/40"> · {bookingOriginNote(booking)}</span>}
          </p>
          <p>
            <span className="text-cream/40">Guests:</span> {formatPartySize(booking.adults, booking.children)}
          </p>
          <p>
            <span className="text-cream/40">Breakfast:</span> {formatBreakfast(booking) ?? <span className="text-cream/40">none recorded</span>}
          </p>
          <p>
            <span className="text-cream/40">Purpose:</span> {BOOKING_PURPOSE_LABELS[booking.purpose]}
          </p>
          <p title={STAY_TOTAL_HINT}>
            <span className="text-cream/40">{STAY_TOTAL_LABEL}:</span> {formatBaht(booking.totalPrice)}
            {Number(booking.earlyDepartureFee ?? 0) > 0 && (
              <span className="text-cream/40">
                {" "}
                + {formatBaht(booking.earlyDepartureFee)} early departure
              </span>
            )}
          </p>
          <p>
            <span className="text-cream/40">Booked on:</span> {formatTimestampDate(booking.bookedAt ?? booking.createdAt)}
          </p>
          {booking.status === "CANCELLED" && (
            <p>
              <span className="text-cream/40">Cancellation reason:</span>{" "}
              {booking.cancellationReason ?? <span className="text-cream/40">not recorded</span>}
            </p>
          )}
          <div className="pt-2">
            <BookingGuestLinkSection booking={booking} />
          </div>
        </div>
          <BookingNotes key={`notes-${booking.notes ?? ""}`} bookingId={booking.id} notes={booking.notes} />
          <BookingStatusForm
            // The form seeds its fields from these props once. A folio payment (or check-out)
            // elsewhere on this page changes them through router.refresh() - e.g. NEW -> PAID -
            // and without remounting, the dropdown kept showing the old status until a reload.
            key={[booking.guestName, booking.guestEmail, booking.guestPhone, booking.status, booking.paymentNote, booking.channel, booking.purpose, booking.adults, booking.children, booking.breakfastGuests, booking.breakfastRate].join("|")}
            bookingId={booking.id}
            guestName={booking.guestName}
            currentEmail={booking.guestEmail ?? null}
            currentPhone={booking.guestPhone ?? null}
            currentStatus={booking.status}
            occupancyStatus={booking.occupancyStatus}
            balanceDue={booking.balanceDue}
            currentPaymentNote={booking.paymentNote}
            currentChannel={booking.channel}
            currentPurpose={booking.purpose}
            currentAdults={booking.adults}
            currentChildren={booking.children}
            currentBreakfastGuests={booking.breakfastGuests ?? null}
            currentBreakfastRate={booking.breakfastRate ?? null}
            folio={folio}
          />
        </div>

        <div className="space-y-6">
          <BookingOccupancyPanel
            booking={booking}
            balanceDue={folio ? folio.balanceDue : null}
            overstayNights={folio ? folio.overstayNights : null}
            overstayIncludesTonight={folio ? folio.overstayIncludesTonight : false}
            overstayTotal={folio ? folio.overstayTotal : null}
            canUndo={canManage}
          />
          {/* The target of "Extend the stay" in the overstay notice. */}
          <div id="stay-dates" className="scroll-mt-6" />
          <BookingScheduleForm booking={booking} units={assignableUnits} canEdit={canEditSchedule} canManage={canManage} />
          {/* The calendar panel's relocation and per-segment actions - the page had only the dates
              form, so a stay could be moved to another room from the calendar but not from here. */}
          <BookingRoomsCard booking={booking} canEdit={canEditSchedule} canManage={canManage} />
        </div>
      </div>

      {folioFailed ? (
        <div className="mt-10 pt-10 border-t border-cream/10">
          <p className="eyebrow text-cream/50 mb-3">Folio</p>
          <div className="bg-coral/10 border border-coral/30 rounded-xl p-6">
            <p className="text-coral text-sm font-medium">
              Couldn&rsquo;t load the amount due — verify the total manually (room + any POS room charges) before
              checkout.
            </p>
          </div>
        </div>
      ) : (
        folio && (
          // The target of "Take payment" in the check-out dialog.
          <div id="folio" className="scroll-mt-6 mt-10 pt-10 border-t border-cream/10">
            <div className="flex items-baseline justify-between gap-4 mb-3">
              <p className="eyebrow text-cream/50">Folio</p>
              <Link href={`/admin/bookings/${booking.id}/bill`} className="text-sm text-sea hover:text-coral transition-colors">
                Print bill
              </Link>
            </div>
            {/* Every figure is the server's (BookingFolio) - charged, collected, and the one balance
                that check-out, the Today board and the Stay panel above all show. Nothing is summed
                here: "Total due" used to be room + charges regardless of what was paid or of PAID,
                so it disagreed with the "still owed" warning and the desk couldn't tell what to collect. */}
            <div className="bg-ink2/40 border border-cream/10 rounded-xl p-6">
              <div className="space-y-1 text-sm text-cream/60">
                <FolioLine label={booking.status === "CANCELLED" ? "Room (cancelled — not charged)" : "Room"} amount={folio.roomTotal} />
                {Number(folio.earlyDepartureFee) > 0 && <FolioLine label="Early departure (unused nights)" amount={folio.earlyDepartureFee} />}
                {folio.overstayNights > 0 && (
                  <FolioLine
                    label={overstayFolioLabel(folio.overstayNights)}
                    amount={folio.overstayTotal}
                  />
                )}
                <FolioLine label={`POS room charges (${folio.roomChargeCount})`} amount={folio.roomChargesGross} />
                <div className="flex items-center justify-between pt-1 text-cream/80">
                  <span>Total charged</span>
                  <span>{formatBaht(folio.folioTotal)}</span>
                </div>
                {Number(folio.paidTotal) > 0 && <FolioLine label="Paid at the desk" amount={folio.paidTotal} negative />}
                {Number(folio.settledOutside) > 0 && (
                  <FolioLine label="Room settled outside (marked Paid)" amount={folio.settledOutside} negative />
                )}
              </div>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-cream/10">
                <span className="font-display italic text-lg text-cream">Balance due</span>
                <span
                  className={`font-display italic text-4xl ${
                    Number(folio.balanceDue) <= 0 ? "text-sea" : booking.owes === true ? "text-coral" : "text-cream"
                  }`}
                >
                  {formatBaht(folio.balanceDue)}
                </span>
              </div>
              {Number(folio.creditBalance) > 0 && (
                <p className="mt-2 text-sm text-amber-400">
                  {formatBaht(folio.creditBalance)} was collected beyond what&rsquo;s charged &mdash;{" "}
                  {booking.status === "CANCELLED"
                    ? "the booking was cancelled after it was paid."
                    : booking.occupancyStatus === "NO_SHOW"
                      ? "the guest did not come."
                      : "the price fell after it was paid."}{" "}
                  {user?.role === "ADMIN" ? "Give it back to the guest and record it with Refund." : "An administrator records the refund here."}
                </p>
              )}
              <FolioPaymentPanel
                bookingId={booking.id}
                outstanding={folio.balanceDue}
                payments={folioPayments}
                credit={folio.creditBalance}
                guestName={booking.guestName}
                isAdmin={user?.role === "ADMIN"}
              />
            </div>
          </div>
        )
      )}

      {posOrders === null && (
        <div className="mt-10 pt-10 border-t border-cream/10">
          <p className="eyebrow text-cream/50 mb-3">Room charges</p>
          <p className="text-sm text-coral">Couldn&rsquo;t load the restaurant and spa charges — reload to see them. The folio above already includes them.</p>
        </div>
      )}

      {posOrders !== null && posOrders.length > 0 && (
        <div className="mt-10 pt-10 border-t border-cream/10">
          <p className="eyebrow text-cream/50 mb-3">Room charges</p>
          <div className="space-y-2">
            {posOrders.map((po) => (
              <Link
                key={po.orderId}
                href={`/admin/pos/orders/${po.orderId}`}
                className="flex items-center justify-between gap-4 bg-ink2/40 border border-cream/10 rounded-xl p-4 text-sm hover:bg-cream/5 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-cream/70 truncate">
                    {po.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </p>
                  <p className="text-xs text-cream/40">{formatTimestamp(po.paidAt)}</p>
                </div>
                <span className="text-cream shrink-0">{formatBaht(po.amount)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {canManage && auditLog === null && (
        <div className="mt-10 pt-10 border-t border-cream/10">
          <p className="eyebrow text-cream/50 mb-3">History</p>
          <p className="text-sm text-coral">Couldn&rsquo;t load the history — reload to see it.</p>
        </div>
      )}

      {auditLog && (
        <div className="mt-10 pt-10 border-t border-cream/10">
          <p className="eyebrow text-cream/50 mb-3">History</p>
          {auditLog.items.length === 0 ? (
            <p className="text-sm text-cream/40">No recorded actions on this booking yet.</p>
          ) : (
            <div className="space-y-2">
              {auditLog.items.map((entry) => {
                const shown = describeAuditEntry(entry);
                return (
                  <div key={entry.id} className="bg-ink2/40 border border-cream/10 rounded-xl p-4 text-sm">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <span className="text-cream/70">{shown.text}</span>
                      <span className="text-xs text-cream/40 shrink-0">{formatTimestamp(entry.createdAt)}</span>
                    </div>
                    <p className="text-xs text-cream/40 mt-2">{shown.actor}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FolioLine({ label, amount, negative = false }: { label: string; amount: string; negative?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span>{label}</span>
      <span>
        {negative ? "−" : ""}{formatBaht(amount)}
      </span>
    </div>
  );
}
