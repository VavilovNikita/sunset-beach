import { describe, expect, it } from "vitest";
import { earliestArrival, stayOverNote } from "./stayChange";

describe("stayOverNote", () => {
  it("names a departed or cancelled stay", () => {
    expect(stayOverNote({ status: "PAID", occupancyStatus: "CHECKED_OUT" })).toContain("checked out");
    expect(stayOverNote({ status: "CANCELLED", occupancyStatus: "EXPECTED" })).toContain("cancelled");
  });

  it("is null while the stay can still change", () => {
    expect(stayOverNote({ status: "CONFIRMED", occupancyStatus: "CHECKED_IN" })).toBeNull();
    expect(stayOverNote({ status: "NEW", occupancyStatus: "NO_SHOW" })).toBeNull();
  });
});

describe("earliestArrival", () => {
  it("is today below MANAGER", () => {
    expect(earliestArrival("2026-12-05", "2026-11-29", false)).toBe("2026-11-29");
  });

  it("is the stay's own arrival once it has begun", () => {
    expect(earliestArrival("2026-11-27", "2026-11-29", false)).toBe("2026-11-27");
  });

  it("is unlimited for a manager", () => {
    expect(earliestArrival("2026-12-05", "2026-11-29", true)).toBeUndefined();
  });
});
