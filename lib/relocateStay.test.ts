import { describe, expect, it } from "vitest";
import { RELOCATE_EVENT, openRelocationOnScreen, relocateHref } from "./relocateStay";

describe("relocateStay", () => {
  it("leads to the booking page's relocation form", () => {
    expect(relocateHref("b1")).toBe("/admin/bookings/b1#relocate");
  });

  it("is handled by a form of that booking on screen", () => {
    const target = new EventTarget();
    target.addEventListener(RELOCATE_EVENT, (e) => {
      if ((e as CustomEvent<string>).detail === "b1") e.preventDefault();
    });
    expect(openRelocationOnScreen("b1", target)).toBe(true);
    expect(openRelocationOnScreen("b2", target)).toBe(false);
  });

  it("is not handled with no form on screen", () => {
    expect(openRelocationOnScreen("b1", new EventTarget())).toBe(false);
  });
});
