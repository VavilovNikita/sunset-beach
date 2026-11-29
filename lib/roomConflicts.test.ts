import { describe, expect, it } from "vitest";
import { roomConflictHref } from "./roomConflicts";

describe("roomConflictHref", () => {
  it("opens the booking the server names", () => {
    expect(roomConflictHref({ kind: "OVERSTAY_ARRIVAL", bookingId: "b1" })).toBe("/admin/bookings/b1");
  });

  it("lands on the room picker for a move with no room chosen", () => {
    expect(roomConflictHref({ kind: "MOVE_WITHOUT_ROOM", bookingId: "b2" })).toBe("/admin/bookings/b2#choose-room");
  });
});
