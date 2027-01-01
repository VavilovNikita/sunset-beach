import { describe, expect, it } from "vitest";
import { computeRoomStats as compute, loadBookingsMadeSince } from "./adminStats";
import type { Booking, BookingPage, Room } from "./types";

const NOW = new Date(Date.UTC(2026, 5, 15, 10, 0, 0)); // 2026-06-15, mid-month

function room(overrides: Partial<Room>): Room {
  return {
    id: overrides.id ?? "room-1",
    name: "Standard Room",
    description: "",
    capacity: 2,
    activeUnitCount: 5,
    basePrice: "1000.00",
    images: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function booking(overrides: Partial<Booking>): Booking {
  return {
    id: overrides.id ?? "booking-1",
    roomId: "room-1",
    room: room({}),
    roomUnitId: null,
    roomUnit: null,
    guestName: "Test Guest",
    guestEmail: "",
    guestPhone: "",
    guestId: null,
    guest: null,
    checkIn: "2026-06-15",
    checkOut: "2026-06-18",
    totalPrice: "3000.00",
    balanceDue: "3000.00",
    status: "CONFIRMED",
    channel: "DIRECT",
    purpose: "STANDARD",
    adults: 1,
    children: 0,
    paymentNote: null,
    occupancyStatus: "EXPECTED",
    checkedInAt: null,
    checkedOutAt: null,
    segments: [],
    externalReference: null,
    externalChannel: null,
    cancellationReason: null,
    createdAt: "2026-06-15T09:00:00.000Z",
    updatedAt: "2026-06-15T09:00:00.000Z",
    ...overrides,
  };
}

// Both lists hold the same bookings here: each figure must pick what it is about on its own.
const computeRoomStats = (now: Date, rooms: Room[], bookings: Booking[]) => compute(now, rooms, { stays: bookings, made: bookings });

describe("computeRoomStats", () => {
  it("leaves a marked no-show out of the occupied nights, not out of today's arrivals", () => {
    const came = booking({ id: "a" });
    const noShow = booking({ id: "b", occupancyStatus: "NO_SHOW" });
    const rooms = [room({ activeUnitCount: 1 })];
    expect(computeRoomStats(NOW, rooms, [came, noShow]).occupancyPct).toBe(computeRoomStats(NOW, rooms, [came]).occupancyPct);
    expect(computeRoomStats(NOW, rooms, [noShow]).occupancyPct).toBe(0);
    expect(computeRoomStats(NOW, rooms, [came, noShow]).arrivalsToday).toBe(2);
  });

  it("counts a booking created today toward bookingsToday and bookingsThisWeek", () => {
    const stats = computeRoomStats(NOW, [], [booking({ createdAt: "2026-06-15T08:00:00.000Z" })]);
    expect(stats.bookingsToday).toBe(1);
    expect(stats.bookingsThisWeek).toBe(1);
  });

  it("does not count a booking created yesterday toward bookingsToday", () => {
    const stats = computeRoomStats(NOW, [], [booking({ createdAt: "2026-06-14T08:00:00.000Z" })]);
    expect(stats.bookingsToday).toBe(0);
    expect(stats.bookingsThisWeek).toBe(1); // still within the rolling 7-day window
  });

  it("does not count a booking created 8 days ago toward bookingsThisWeek", () => {
    const stats = computeRoomStats(NOW, [], [booking({ createdAt: "2026-06-07T08:00:00.000Z" })]);
    expect(stats.bookingsThisWeek).toBe(0);
  });

  it("does not count a booking created tomorrow (clock skew guard) toward either", () => {
    const stats = computeRoomStats(NOW, [], [booking({ createdAt: "2026-06-16T00:00:01.000Z" })]);
    expect(stats.bookingsToday).toBe(0);
    expect(stats.bookingsThisWeek).toBe(0);
  });

  it("derives no revenue from booking status", () => {
    // Room revenue on the dashboard used to be the sum of totalPrice over PAID bookings - but PAID is
    // a status, not a payment. The figure is now the server's recorded payments (PaymentsSummary
    // .folioPaymentsTotal); this guards against a status-derived number creeping back in here.
    const stats = computeRoomStats(NOW, [], [
      booking({ id: "b1", status: "PAID", checkIn: "2026-06-05", totalPrice: "1500.00" }),
      booking({ id: "b2", status: "PAID", checkIn: "2026-06-25", totalPrice: "2500.00" }),
    ]);
    expect(Object.keys(stats).sort()).toEqual(["arrivalsToday", "bookingsThisWeek", "bookingsToday", "occupancyPct"]);
  });

  it("computes occupancy from booked nights within the 30-day window over total active units", () => {
    const stats = computeRoomStats(
      NOW,
      [room({ id: "r1", activeUnitCount: 2 })],
      // 3 nights booked out of 2 units * 30-day window = 60 room-nights -> 5%
      [booking({ checkIn: "2026-06-15", checkOut: "2026-06-18" })]
    );
    expect(stats.occupancyPct).toBe(5); // round(3/60 * 100) = 5
  });

  it("excludes a CANCELLED booking from occupancy", () => {
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 2 })], [
      booking({ status: "CANCELLED", checkIn: "2026-06-15", checkOut: "2026-06-18" }),
    ]);
    expect(stats.occupancyPct).toBe(0);
  });

  it("excludes a stay that has already checked out before today from occupancy", () => {
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 2 })], [
      booking({ checkIn: "2026-06-01", checkOut: "2026-06-05" }),
    ]);
    expect(stats.occupancyPct).toBe(0);
  });

  it("counts tonight for a guest still checked in past their checkOut (overstay)", () => {
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 1 })], [
      booking({ checkIn: "2026-06-01", checkOut: "2026-06-05", occupancyStatus: "CHECKED_IN" }),
    ]);
    // 1 overstay night (tonight, 06-15) out of 1 unit * 30 = 30 -> 3%
    expect(stats.occupancyPct).toBe(3);
  });

  it("counts a guest due out today only through the agreed dates, not as an overstay", () => {
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 1 })], [
      booking({ checkIn: "2026-06-10", checkOut: "2026-06-15", occupancyStatus: "CHECKED_IN" }),
    ]);
    expect(stats.occupancyPct).toBe(0);
  });

  it("clips a stay that started before today to only count nights from today onward", () => {
    // Checked in 5 days ago, checks out in 3 days: only the remaining 3 nights (today + 2) fall
    // inside the occupancy window, not all 8.
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 1 })], [
      booking({ checkIn: "2026-06-10", checkOut: "2026-06-18" }),
    ]);
    // 3 nights (06-15, 06-16, 06-17) out of 1 unit * 30 = 30 -> 10%
    expect(stats.occupancyPct).toBe(10);
  });

  it("clips a stay extending past the occupancy window to the window's edge", () => {
    const stats = computeRoomStats(NOW, [room({ activeUnitCount: 1 })], [
      booking({ checkIn: "2026-06-01", checkOut: "2026-12-01" }), // far past the 30-day window
    ]);
    // Full 30-day window booked, 1 unit -> 100%
    expect(stats.occupancyPct).toBe(100);
  });

  it("is 0% occupancy when there are no active units, not a division error", () => {
    const stats = computeRoomStats(NOW, [], [booking({ checkIn: "2026-06-15", checkOut: "2026-06-18" })]);
    expect(stats.occupancyPct).toBe(0);
    expect(Number.isFinite(stats.occupancyPct)).toBe(true);
  });

  it("sums activeUnitCount across multiple room types for the occupancy denominator", () => {
    const stats = computeRoomStats(
      NOW,
      [room({ id: "r1", activeUnitCount: 2 }), room({ id: "r2", activeUnitCount: 3 })],
      [booking({ checkIn: "2026-06-15", checkOut: "2026-06-18" })]
    );
    // 3 nights / (5 units * 30) = 150 -> 2%
    expect(stats.occupancyPct).toBe(2);
  });

  it("counts arrivals (stays starting today, not cancelled) apart from bookings made today", () => {
    const stats = computeRoomStats(NOW, [], [
      booking({ id: "a1", checkIn: "2026-06-15", createdAt: "2026-05-01T09:00:00.000Z" }), // arrives today, made long ago
      booking({ id: "a2", checkIn: "2026-06-15", status: "CANCELLED" }), // cancelled: not an arrival
      booking({ id: "a3", checkIn: "2026-08-01", createdAt: "2026-06-15T09:00:00.000Z" }), // made today, arrives later
    ]);
    expect(stats.arrivalsToday).toBe(1);
    expect(stats.bookingsToday).toBe(2);
  });
});

describe("loadBookingsMadeSince", () => {
  const pageOf = (items: Booking[], page: number): BookingPage => ({ items, page, pageSize: 200, totalCount: 9999 });

  it("stops at the first page that reaches back before the week", async () => {
    const asked: number[] = [];
    const made = await loadBookingsMadeSince("2026-06-09", async (page) => {
      asked.push(page);
      return pageOf([booking({ id: "new", createdAt: "2026-06-15T08:00:00.000Z" }), booking({ id: "old", createdAt: "2026-06-01T08:00:00.000Z" })], page);
    });
    expect(asked).toEqual([0]);
    expect(made.map((b) => b.id)).toEqual(["new"]);
  });

  it("goes on while a whole page is from this week", async () => {
    const full = Array.from({ length: 200 }, (_, i) => booking({ id: `b${i}`, createdAt: "2026-06-14T08:00:00.000Z" }));
    const asked: number[] = [];
    const made = await loadBookingsMadeSince("2026-06-09", async (page) => {
      asked.push(page);
      return pageOf(page === 0 ? full : [booking({ id: "last", createdAt: "2026-06-10T08:00:00.000Z" })], page);
    });
    expect(asked).toEqual([0, 1]);
    expect(made).toHaveLength(201);
  });

  it("counts the week by the hotel's day", async () => {
    const made = await loadBookingsMadeSince("2026-06-09", async (page) =>
      pageOf([booking({ id: "bangkok-9th", createdAt: "2026-06-08T17:30:00.000Z" }), booking({ id: "bangkok-8th", createdAt: "2026-06-08T16:30:00.000Z" })], page)
    );
    expect(made.map((b) => b.id)).toEqual(["bangkok-9th"]);
  });
});
