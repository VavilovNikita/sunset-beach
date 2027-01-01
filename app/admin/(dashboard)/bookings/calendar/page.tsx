import Link from "next/link";
import { backendJson } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { requireRoleAtLeast, hasRoleAtLeast } from "@/lib/rbac";
import { daysBetweenUTC, parseDateKey, toDateKey } from "@/lib/bookings";
import { MAX_CALENDAR_RANGE_DAYS, periodFromToday, toExclusiveFromParam } from "@/lib/calendarRange";
import { hotelDateKey } from "@/lib/hotelDate";
import BookingCalendarGrid from "@/components/admin/BookingCalendarGrid";
import NewBookingButton from "@/components/admin/NewBookingButton";
import CalendarPeriodPersistence from "@/components/admin/CalendarPeriodPersistence";
import CalendarPeriodControls from "@/components/admin/CalendarPeriodControls";
import type { BookingCalendarResponse } from "@/lib/types";

export const metadata = { title: "Calendar" };

// Opens on today (the hotel's date), a month wide. CalendarPeriodPersistence then keeps the
// width the user last chose, still starting today.
function defaultPeriod() {
  const { from, to } = periodFromToday(hotelDateKey(new Date()), null);
  return { from: parseDateKey(from), to: parseDateKey(to) };
}

// Both `from` and `to` have to be present and well-formed together, or the whole pair is
// discarded in favor of the default - a lone/malformed param (a hand-edited URL, a stale link) is
// treated the same as no params at all rather than half-applied.
function parsePeriodParams(from: string | undefined, to: string | undefined) {
  if (from && to) {
    try {
      const parsedFrom = parseDateKey(from);
      // The address' `to` is the last day shown; the page works with the exclusive end.
      const parsedTo = toExclusiveFromParam(to);
      if (parsedFrom.getTime() < parsedTo.getTime()) return { from: parsedFrom, to: parsedTo };
    } catch {
      // fall through to default
    }
  }
  return defaultPeriod();
}

export default async function AdminBookingCalendarPage(
  props: {
    searchParams: Promise<{ from?: string; to?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // GET /bookings/calendar is CASHIER+ on the backend (matches GET /bookings/*).
  const user = await requireRoleAtLeast("CASHIER");
  const canManage = hasRoleAtLeast(user.role, "MANAGER");

  const { from: fromDate, to: toDate } = parsePeriodParams(searchParams.from, searchParams.to);
  const from = toDateKey(fromDate);
  const to = toDateKey(toDate);
  const rangeDays = daysBetweenUTC(fromDate, toDate);

  // Same cap GET /bookings/calendar enforces server-side (BookingCalendarService -
  // MAX_CALENDAR_RANGE_DAYS, sunset repo) - checked here too so a range that's too large never
  // even reaches the network, and CalendarPeriodControls checks it again before it navigates here
  // at all. Both are just the convenience path; the backend's own check is what actually protects
  // it regardless of what either frontend check does or doesn't catch (a hand-edited URL, a stale
  // bookmark from before this constant last changed, localStorage from a much older session).
  const rangeTooLarge = rangeDays > MAX_CALENDAR_RANGE_DAYS;

  // A bare visit has no range yet: the stored width lives in this browser's localStorage, which only
  // CalendarPeriodPersistence can read, and it replaces the URL at once. Fetching and drawing a default
  // month here first made the calendar visibly switch from 31 to 91 days after loading.
  const bareVisit = !searchParams.from && !searchParams.to;

  let data: BookingCalendarResponse | null = null;
  let loadError: string | null = null;
  if (!rangeTooLarge && !bareVisit) {
    try {
      data = await backendJson<BookingCalendarResponse>(`/bookings/calendar?from=${from}&to=${to}`, { auth: true });
    } catch (e) {
      if (e instanceof BackendError && e.status === 400) {
        loadError = e.message;
      } else {
        throw e;
      }
    }
  }

  return (
    <div>
      <CalendarPeriodPersistence
        hasExplicitParams={Boolean(searchParams.from || searchParams.to)}
        currentFrom={from}
        currentTo={to}
      />

      <div className="mb-2">
        <p className="eyebrow text-sea mb-2">Reservations</p>
        <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
          <h1 className="font-display italic text-3xl">Calendar</h1>
          <NewBookingButton canSetPrice={canManage} />
        </div>
      </div>

      {bareVisit ? (
        <p className="text-sm text-cream/50">Opening the calendar…</p>
      ) : (
        <CalendarPeriodControls from={from} to={to} />
      )}

      <p className="text-xs text-cream/40 mb-4">
        Drag across free nights on a room's row to create a booking. Drag a booking's edge to change dates, or drag the
        whole bar to move it. Double-click a booking (tap on a touch screen) to open its details, change its status, or relocate it to another room.
        {/* The number on each room type's header row is rooms left that night - the same server figure the Rates &
            availability table shows, so the two can't disagree (AvailabilityCalendarAgreementTests, sunset repo). */}{" "}
        Prices by night and room blocks are on{" "}
        <Link href="/admin/rates" className="underline hover:text-cream">
          Rates &amp; availability
        </Link>
        .
      </p>

      {bareVisit ? null : rangeTooLarge ? (
        <p className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3">
          That range is {rangeDays} days — the calendar can show at most {MAX_CALENDAR_RANGE_DAYS} days (about a year)
          at once. Pick a shorter period above.
        </p>
      ) : loadError ? (
        <p className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3">{loadError}</p>
      ) : (
        <BookingCalendarGrid data={data!} canManage={canManage} />
      )}
    </div>
  );
}
