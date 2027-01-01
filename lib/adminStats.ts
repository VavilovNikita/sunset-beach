import { backendJson } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { addDaysUTC, dateOnlyUTC, startOfMonthUTC, endOfMonthUTC, toDateKey } from "@/lib/bookings";
import type { Booking, BookingPage, Room } from "@/lib/types";
import type { PaymentsSummary } from "@/lib/posTypes";
import { overdueDaysFor } from "@/lib/overstay";
import { addDaysToDateKey, hotelDateKey } from "@/lib/hotelDate";

const OCCUPANCY_WINDOW_DAYS = 30;
const MADE_PAGE_SIZE = 200;

// Three explicit outcomes rather than `PaymentsSummary | null` — "the
// manager isn't allowed to see this" (hide the POS cards, no complaint) and
// "the request failed" (say so, don't render as if there were simply
// nothing) need different UI, and collapsing them into one falsy value
// would lose that distinction the same way folio's silent-`null` bug did.
export type DashboardPosSummary =
  | { status: "ok"; data: PaymentsSummary }
  | { status: "forbidden" }
  | { status: "error" };

async function getPosSummary(from: string, to: string): Promise<DashboardPosSummary> {
  try {
    const data = await backendJson<PaymentsSummary>(`/payments/summary?from=${from}&to=${to}`, { auth: true });
    return { status: "ok", data };
  } catch (e) {
    if (e instanceof BackendError && e.status === 403) return { status: "forbidden" };
    return { status: "error" };
  }
}

// Same three-outcome shape as DashboardPosSummary above, for the same reason: GET /rooms and
// GET /bookings are CASHIER+ on the backend, and WAITER is below that — a WAITER opening the
// dashboard (still everyone's reachable landing page, see AdminSidebar) must see a dashboard
// with these cards missing, not a fully crashed page. This is exactly the bug the regression
// pass found: getDashboardStats() used to await these unconditionally, so a plain 403 became an
// uncaught rejection during the page's server render — a 500 for the whole route, not just a
// missing widget.
type DashboardRoomStats =
  | {
      status: "ok";
      bookingsToday: number;
      bookingsThisWeek: number;
      // Stays that start today (checkIn = today, not cancelled) - a different question from bookingsToday, which
      // counts bookings that were *made* today whatever dates they are for.
      arrivalsToday: number;
      occupancyPct: number;
    }
  | { status: "forbidden" }
  | { status: "error" };

// The actual aggregation, split out from getRoomStats so it's testable without mocking a
// fetch: given "now" plus the room/booking lists that would otherwise come straight off the
// network (`stays` - who holds a room in the window, `made` - what was booked lately; see
// getRoomStats for how little of the history that is), it's a pure function - same input, same output, every time. This is exactly the
// kind of arithmetic a bug hides in silently (a wrong comparison operator doesn't crash
// anything, it just quietly zeroes a number - see parseDateKey's history in lib/bookings.ts),
// so it's covered by lib/adminStats.test.ts rather than only ever eyeballed on the dashboard.
export function computeRoomStats(
  now: Date,
  rooms: Room[],
  { stays, made }: { stays: Booking[]; made: Booking[] }
): { bookingsToday: number; bookingsThisWeek: number; arrivalsToday: number; occupancyPct: number } {
  // "Today" and "this month" are the hotel's (Asia/Bangkok), not the UTC day `now` falls in or the
  // machine's zone: a booking made at 02:00 Bangkok is still yesterday in UTC.
  const todayKey = hotelDateKey(now);
  const todayStart = dateOnlyUTC(todayKey);
  const tomorrowStart = addDaysUTC(todayStart, 1);
  const weekStart = addDaysUTC(todayStart, -6); // rolling 7-day window, inclusive of today
  const occupancyWindowEnd = addDaysUTC(todayStart, OCCUPANCY_WINDOW_DAYS);

  let bookingsToday = 0;
  let bookingsThisWeek = 0;
  let arrivalsToday = 0;
  let bookedNights = 0;

  for (const b of made) {
    const createdAt = dateOnlyUTC(hotelDateKey(new Date(b.createdAt)));
    if (createdAt >= todayStart && createdAt < tomorrowStart) bookingsToday += 1;
    if (createdAt >= weekStart && createdAt < tomorrowStart) bookingsThisWeek += 1;
  }

  for (const b of stays) {
    const checkIn = dateOnlyUTC(b.checkIn);
    const checkOut = dateOnlyUTC(b.checkOut);
    if (b.status !== "CANCELLED" && checkIn.getTime() === todayStart.getTime()) arrivalsToday += 1;

    // A marked no-show is not an occupied night, as in the room reports.
    if (b.status !== "CANCELLED" && b.occupancyStatus !== "NO_SHOW" && checkIn < occupancyWindowEnd && checkOut > todayStart) {
      const start = checkIn > todayStart ? checkIn : todayStart;
      const end = checkOut < occupancyWindowEnd ? checkOut : occupancyWindowEnd;
      bookedNights += Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
    }

    // A guest still checked in past checkOut holds their room tonight (the backend's OverstayRule,
    // same rule the manager report and In house count). Their agreed dates end before today, so
    // the window above gave them nothing - tonight is the one overstay night inside it.
    if (overdueDaysFor(b, toDateKey(todayStart)) > 0) bookedNights += 1;
  }

  // Each Room row is a room *type*; activeUnitCount is how many physical
  // RoomUnits currently sell under it — occupancy must be denominated by
  // total units, not by the number of room types.
  const totalUnits = rooms.reduce((sum, r) => sum + r.activeUnitCount, 0);
  const totalRoomNights = totalUnits * OCCUPANCY_WINDOW_DAYS;
  const occupancyPct = totalRoomNights > 0 ? Math.round((bookedNights / totalRoomNights) * 100) : 0;

  // No revenue here on purpose: room revenue used to be summed from bookings whose status was PAID,
  // and a status is not a payment (it can be set with nothing collected). The dashboard's room
  // figure is the server's recorded payments (PaymentsSummary.folioPaymentsTotal) - see getPosSummary.
  return { bookingsToday, bookingsThisWeek, arrivalsToday, occupancyPct };
}

// The bookings made since the start of the rolling week, newest first, a page at a time: the search
// endpoint sorts by when a booking was made, so the first one made earlier ends it - one page in an
// ordinary week. (The cap only stops an endless loop, 20 x 200 bookings in seven days.)
export async function loadBookingsMadeSince(
  weekStartKey: string,
  loadPage: (page: number) => Promise<BookingPage>
): Promise<Booking[]> {
  const made: Booking[] = [];
  for (let page = 0; page < 20; page++) {
    const { items } = await loadPage(page);
    const recent = items.filter((b) => hotelDateKey(new Date(b.createdAt)) >= weekStartKey);
    made.push(...recent);
    if (recent.length < MADE_PAGE_SIZE) break;
  }
  return made;
}

async function getRoomStats(now: Date): Promise<DashboardRoomStats> {
  try {
    const today = hotelDateKey(now);
    const [rooms, stays, made] = await Promise.all([
      backendJson<Room[]>("/rooms", { auth: true }),
      // Whoever holds a room from today to the end of the window - an overstaying guest included (the
      // server's rule for this filter) - never the whole history: with three years of bookings that was
      // 17 MB and several seconds on every opening of the dashboard.
      backendJson<Booking[]>(`/bookings?from=${today}&to=${addDaysToDateKey(today, OCCUPANCY_WINDOW_DAYS)}`, { auth: true }),
      loadBookingsMadeSince(addDaysToDateKey(today, -6), (page) =>
        backendJson<BookingPage>(`/bookings/search?sort=CREATED_AT&direction=DESC&page=${page}&pageSize=${MADE_PAGE_SIZE}`, { auth: true })
      ),
    ]);

    return { status: "ok", ...computeRoomStats(now, rooms, { stays, made }) };
  } catch (e) {
    if (e instanceof BackendError && e.status === 403) return { status: "forbidden" };
    return { status: "error" };
  }
}

// No dedicated stats endpoint exists on the Java side, so this asks for the few bookings the four
// figures are about and counts them here.
export async function getDashboardStats() {
  const now = new Date();
  const hotelToday = dateOnlyUTC(hotelDateKey(now));
  const monthStart = startOfMonthUTC(hotelToday);
  const monthEnd = endOfMonthUTC(hotelToday);

  const [roomStats, posSummary] = await Promise.all([
    getRoomStats(now),
    // Same period as room revenue: the current calendar month.
    getPosSummary(toDateKey(monthStart), toDateKey(monthEnd)),
  ]);

  return {
    roomStats,
    occupancyWindowDays: OCCUPANCY_WINDOW_DAYS,
    posSummary,
  };
}
