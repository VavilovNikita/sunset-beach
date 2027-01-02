import { describe, expect, it } from "vitest";
import { resolveUnitDisplay } from "./propertyMapDisplay";
import type { PropertyMapUnit } from "./types";

const TODAY = "2026-09-02";

function unit(overrides: Partial<PropertyMapUnit> = {}): PropertyMapUnit {
  return {
    roomUnitId: "unit-1",
    roomId: "room-1",
    roomName: "Ocean View Suite",
    unitLabel: "203",
    isActive: true,
    housekeepingStatus: "CLEAN",
    positionX: 0.5,
    positionY: 0.5,
    currentBooking: null,
    activeBlock: null,
    openMaintenanceTask: null,
    ...overrides,
  };
}

describe("resolveUnitDisplay — base fill", () => {
  it("a vacant, active, unblocked room is the one 'pop' color: vacant", () => {
    expect(resolveUnitDisplay(unit(), TODAY).fill).toBe("vacant");
  });

  it("a checked-in guest reads as occupied", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Somchai", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).fill).toBe("occupied");
  });

  it("a today-covering block on an otherwise-vacant room reads as blocked, not vacant", () => {
    const u = unit({ activeBlock: { reason: "AC is leaking", fromDate: "2026-09-01", toDate: "2026-09-04" } });
    expect(resolveUnitDisplay(u, TODAY).fill).toBe("blocked");
  });

  it("a room a booking has tonight without its guest reads as held, not vacant; a block still wins", () => {
    const heldTonight = { bookingId: "b1", guestName: "Nora", message: "Held until 5 Sep 2026 for Nora." };
    expect(resolveUnitDisplay(unit({ heldTonight }), TODAY).fill).toBe("held");
    const blocked = unit({ heldTonight, activeBlock: { reason: "AC is leaking", fromDate: "2026-09-01", toDate: "2026-09-04" } });
    expect(resolveUnitDisplay(blocked, TODAY).fill).toBe("blocked");
  });

  it("a permanently deactivated room reads as inactive, regardless of anything else", () => {
    const u = unit({ isActive: false });
    expect(resolveUnitDisplay(u, TODAY).fill).toBe("inactive");
  });

  // The bug caught in plan review: isActive and a today-block are independent facts, not the
  // same "unavailable" flag - deactivation must not be confused with a temporary block.
  it("deactivated AND blocked at once: deactivation wins the fill, and the block is suppressed entirely", () => {
    const u = unit({ isActive: false, activeBlock: { reason: "Flooded", fromDate: "2026-09-02", toDate: "2026-09-02" } });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("inactive");
    expect(result.badges).toEqual([]);
  });

  it("checked-in AND blocked at once (rare overlap): the real guest wins the fill, but a badge still flags the block", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Somchai", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00" },
      activeBlock: { reason: "Scheduled repaint", fromDate: "2026-09-02", toDate: "2026-09-03" },
    });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("occupied");
    expect(result.badges).toContain("blocked-while-occupied");
  });

  it("a deactivated room ignores housekeeping/debt/booking entirely for the fill - never sea, never the occupied tone", () => {
    const u = unit({
      isActive: false,
      housekeepingStatus: "DIRTY",
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: TODAY, occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "500.00" },
    });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("inactive");
    expect(result.badges).toEqual([]);
  });
});

describe("resolveUnitDisplay — badges and their priority", () => {
  it("a clean, settled, checked-in guest gets no badges at all", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual([]);
  });

  it("an outstanding balance on an occupied room shows a debt badge", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "350.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual(["debt"]);
  });

  it("a dirty vacant room shows a dirty badge even though the tile is unoccupied", () => {
    const u = unit({ housekeepingStatus: "DIRTY" });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual(["dirty"]);
  });

  // The exact combination named in the spec: occupied + not cleaned + departing today.
  it("occupied, dirty, departing today: dirty outranks the timing badge (no debt here)", () => {
    const u = unit({
      housekeepingStatus: "DIRTY",
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: TODAY, occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual(["dirty", "departing-today"]);
  });

  it("debt outranks dirty when both are true", () => {
    const u = unit({
      housekeepingStatus: "DIRTY",
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "200.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual(["debt", "dirty"]);
  });

  it("a guest expected to check in today (not yet checked in) shows an arriving badge, fill stays vacant", () => {
    const u = unit({
      currentBooking: { bookingId: "b2", guestName: "Guest", checkOut: "2026-09-06", occupancyStatus: "EXPECTED", owes: false, outstandingBalance: "0.00" },
    });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("vacant");
    expect(result.badges).toEqual(["arriving-today"]);
  });

  it("checkOut not today does not trigger the departing badge", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-08", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual([]);
  });
});

describe("resolveUnitDisplay — maintenance-alert: room silently back on sale while still broken", () => {
  it("an open task with an already-expired block ranks the alert above even debt", () => {
    const u = unit({
      openMaintenanceTask: { taskId: "t1", description: "AC is leaking", status: "OPEN", blockExpired: true },
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "350.00" },
    });
    expect(resolveUnitDisplay(u, TODAY).badges[0]).toBe("maintenance-alert");
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual(["maintenance-alert", "debt"]);
  });

  it("an open task whose block has not expired yet shows no alert badge", () => {
    const u = unit({ openMaintenanceTask: { taskId: "t1", description: "AC is leaking", status: "IN_PROGRESS", blockExpired: false } });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual([]);
  });

  it("no open task at all shows no alert badge", () => {
    const u = unit({ openMaintenanceTask: null });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual([]);
  });

  it("a deactivated unit never shows the alert badge, even with an expired-block task", () => {
    const u = unit({
      isActive: false,
      openMaintenanceTask: { taskId: "t1", description: "AC is leaking", status: "OPEN", blockExpired: true },
    });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("inactive");
    expect(result.badges).toEqual([]);
  });
});

describe("resolveUnitDisplay — overdue guest", () => {
  it("a guest still checked in past their checkOut stays occupied and is flagged overdue, ahead of debt", () => {
    const u = unit({
      currentBooking: {
        bookingId: "b1",
        guestName: "Petrov",
        checkOut: "2026-08-07",
        occupancyStatus: "CHECKED_IN", owes: true,
        outstandingBalance: "900.00",
        overdueDays: 26,
      },
    });
    const result = resolveUnitDisplay(u, TODAY);
    expect(result.fill).toBe("occupied");
    expect(result.badges).toEqual(["overdue", "debt"]);
  });

  it("flags the room overdue when the earlier guest still in it is past check-out", () => {
    const held = (state: "PAST_CHECK_OUT" | "DUE_OUT_TODAY") =>
      unit({
        currentBooking: {
          bookingId: "b2", guestName: "Moved In", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: false, outstandingBalance: "0.00", overdueDays: 0,
          roomStillHeld: { bookingId: "b1", guestName: "Stays On", state, reason: "Room 1 is still held by Stays On" },
        },
      });
    expect(resolveUnitDisplay(held("PAST_CHECK_OUT"), TODAY).badges).toEqual(["overdue"]);
    expect(resolveUnitDisplay(held("DUE_OUT_TODAY"), TODAY).badges).toEqual([]);
  });

  it("no overdue badge when the server says 0 days", () => {
    const u = unit({
      currentBooking: { bookingId: "b1", guestName: "Guest", checkOut: "2026-09-05", occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "0.00", overdueDays: 0 },
    });
    expect(resolveUnitDisplay(u, TODAY).badges).toEqual([]);
  });
});

describe("an arrival waiting for an occupied room", () => {
  const occupied = unit({
    currentBooking: { bookingId: "b1", guestName: "Anna", checkOut: TODAY, occupancyStatus: "CHECKED_IN", owes: true, outstandingBalance: "500.00" },
    waitingArrival: { bookingId: "b2", guestName: "Boris" },
  });

  it("is badged above the debt", () => {
    expect(resolveUnitDisplay(occupied, TODAY).badges.slice(0, 2)).toEqual(["arrival-waiting", "debt"]);
  });

  it("ranks below an overdue guest", () => {
    const late = unit({ ...occupied, currentBooking: { ...occupied.currentBooking!, overdueDays: 2 } });
    expect(resolveUnitDisplay(late, TODAY).badges.slice(0, 2)).toEqual(["overdue", "arrival-waiting"]);
  });
});

