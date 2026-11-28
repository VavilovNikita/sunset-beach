import { describe, expect, it } from "vitest";
import { MOVE_FIRST, moveFirstHref, moveFirstTarget, openMoveFormOnScreen } from "./moveFirst";

describe("moveFirstTarget", () => {
  it("follows the server's flag", () => {
    expect(moveFirstTarget({ relocateFirst: true })).toBe("relocate");
    expect(moveFirstTarget({ roomUnitFirst: true })).toBe("room-unit");
  });

  it("offers no link when neither is flagged", () => {
    expect(moveFirstTarget({})).toBeNull();
  });
});

describe("move-first links", () => {
  it("lead to the booking page's form", () => {
    expect(moveFirstHref("b1", "relocate")).toBe("/admin/bookings/b1#relocate");
    expect(moveFirstHref("b1", "room-unit")).toBe("/admin/bookings/b1#room-unit");
  });

  it("are handled by that form of that booking on screen only", () => {
    const page = new EventTarget();
    page.addEventListener(MOVE_FIRST["room-unit"].event, (e) => {
      if ((e as CustomEvent<string>).detail === "b1") e.preventDefault();
    });
    expect(openMoveFormOnScreen("b1", "room-unit", page)).toBe(true);
    expect(openMoveFormOnScreen("b2", "room-unit", page)).toBe(false);
    expect(openMoveFormOnScreen("b1", "relocate", page)).toBe(false);
  });
});
