import Link from "next/link";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction, hasRoleAtLeast } from "@/lib/rbac";
import { addDaysUTC, dateOnlyUTC, parseDateKey, toDateKey } from "@/lib/bookings";
import { hotelDateKey } from "@/lib/hotelDate";
import LoadProblem from "@/components/LoadProblem";
import SpaScheduleGrid from "@/components/admin/SpaScheduleGrid";
import type { MenuItem, SpaSchedule, SpaTherapist } from "@/lib/posTypes";
import type { Booking } from "@/lib/types";

export const metadata = { title: "Spa appointments" };

// A lone bad ?date= (hand-edited URL, a stale link) falls back to today rather than 500ing -
// same "malformed param treated as absent" convention as the booking calendar's period params.
function parseDateParam(value: string | undefined): string {
  if (value) {
    try {
      parseDateKey(value);
      return value;
    } catch {
      // fall through to today
    }
  }
  // The hotel's date (Asia/Bangkok), not the Next server's zone - same rule as the calendar.
  return hotelDateKey(new Date());
}

export default async function AdminSpaPage(props: { searchParams: Promise<{ date?: string }> }) {
  const searchParams = await props.searchParams;
  // GET /spa-appointments is CASHIER+ or the THERAPIST function on the backend. Below CASHIER the
  // schedule is read only: no booking, moving, cancelling or billing (all CASHIER+ on the server too),
  // and none of the data those need - the guest list is CASHIER+, so it isn't even requested.
  const user = await requireRoleAtLeastOrFunction("CASHIER", "THERAPIST");
  const readOnly = !hasRoleAtLeast(user.role, "CASHIER");
  const canManageTables = hasRoleAtLeast(user.role, "MANAGER");

  const date = parseDateParam(searchParams.date);
  // Bookings whose stay covers `date` inclusive of the departure day (CORRECTION 1 - the guest
  // is still in the hotel that morning): GET /bookings?from&to is `checkOut > from AND checkIn
  // <= to` (see lib/pos/bookingSearchClient.ts's own comment on this endpoint), so from = date-1, to = date
  // widens it to checkOut >= date AND checkIn <= date - exactly the inclusive range the backend
  // itself uses to decide whether to warn.
  const dayBefore = toDateKey(addDaysUTC(dateOnlyUTC(date), -1));
  const [schedule, menuItems, bookings, therapists] = await Promise.all([
    backendJson<SpaSchedule>(`/spa-appointments?date=${date}`, { auth: true }),
    // Every menu item, not just SPA ones, so the create modal can say clearly why a non-treatment
    // item isn't offered rather than silently omitting it - see SpaScheduleGrid.
    backendJsonOrDefault<MenuItem[] | null>("/menu", null, { auth: true }),
    readOnly ? Promise.resolve([] as Booking[]) : backendJsonOrDefault<Booking[] | null>(`/bookings?from=${dayBefore}&to=${date}&spaDate=${date}`, null, { auth: true }),
    backendJsonOrDefault<SpaTherapist[] | null>("/spa-appointments/therapists", null, { auth: true }),
  ]);

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-2">
        <div>
          <p className="eyebrow text-sea mb-2">Spa</p>
          <h1 className="font-display italic text-3xl">Spa</h1>
        </div>
        {/* The sidebar's Spa group lists these too; they stay on the hub's own header as well,
            one tap away from the schedule they're used alongside. */}
        {!readOnly && (
        <div className="flex items-center gap-4 mt-1 flex-wrap justify-end">
          <Link href="/admin/spa/treatments" className="text-sm text-sea hover:text-coral transition-colors underline underline-offset-4">
            Treatments
          </Link>
          {canManageTables && (
            <Link href="/admin/spa/tables" className="text-sm text-sea hover:text-coral transition-colors underline underline-offset-4">
              Tables
            </Link>
          )}
          {/* Table map is CASHIER+ now that it carries live busy/free state, not just pins - see
              that page's own comment. Tables (the raw CRUD list, no live-occupancy value) stays
              MANAGER+ above. */}
          <Link href="/admin/spa/map" className="text-sm text-sea hover:text-coral transition-colors underline underline-offset-4">
            Table map
          </Link>
        </div>
        )}
      </div>
      {readOnly ? (
        <p className="text-xs text-cream/40 mb-6 max-w-2xl">
          Read only. Rows are spa tables, columns are {schedule.slotMinutes}-minute slots from {schedule.openingTime} to{" "}
          {schedule.closingTime}. Double-click an appointment (tap once on a touchscreen) to see its details. Your own
          appointments are outlined.
        </p>
      ) : (
        <p className="text-xs text-cream/40 mb-6 max-w-2xl">
          Rows are spa tables, columns are {schedule.slotMinutes}-minute slots from {schedule.openingTime} to{" "}
          {schedule.closingTime}. Click a free slot to book a treatment; double-click a booked one (tap once on a
          touchscreen) to cancel, mark no-show, or complete it — or drag it to another table or time to reschedule.
        </p>
      )}

      {!readOnly && (
        <LoadProblem
          what={[menuItems === null && "the treatments", bookings === null && "the guests", therapists === null && "the therapists"]}
          hint="Booking a treatment needs them — reload the page. The schedule below is complete."
        />
      )}
      <SpaScheduleGrid
        schedule={schedule}
        menuItems={menuItems ?? []}
        bookings={bookings ?? []}
        therapists={therapists ?? []}
        date={date}
        readOnly={readOnly}
        canManage={canManageTables}
        currentUserId={user.id}
      />
    </div>
  );
}
