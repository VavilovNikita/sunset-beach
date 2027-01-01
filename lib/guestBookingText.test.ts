import { describe, expect, it } from "vitest";
import { guestPartyText, guestStatusMeaning } from "./guestBookingText";

describe("guest account wording", () => {
  it("never calls a request confirmed", () => {
    expect(guestStatusMeaning("NEW", "EXPECTED")).toContain("not confirmed yet");
    expect(guestStatusMeaning("CONFIRMED", "EXPECTED")).toContain("is confirmed");
  });
  it("explains nothing after arrival or for a cancelled booking", () => {
    expect(guestStatusMeaning("CONFIRMED", "CHECKED_IN")).toBeNull();
    expect(guestStatusMeaning("CANCELLED", "EXPECTED")).toBeNull();
  });
  it("counts the party", () => {
    expect(guestPartyText(1, 0)).toBe("1 adult");
    expect(guestPartyText(2, 1)).toBe("2 adults, 1 child");
    expect(guestPartyText(2, 2)).toBe("2 adults, 2 children");
  });
});
