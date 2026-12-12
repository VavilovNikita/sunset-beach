import { describe, expect, it } from "vitest";
import { barAgreesWithCell, dropOutcomeMessage, findClash, findOccupant, grabDayOffset, grabDayOffsetFromNight, isLaterDeparture, isSwapPartner } from "./calendarDrop";

describe("isSwapPartner", () => {
  it("is true for a booking in another room", () => {
    expect(isSwapPartner({ bookingId: "b2", roomUnitId: "u102" }, "b1", "u101")).toBe(true);
  });

  it("is false for a booking in the SAME room - that drop is a date shift, never a 101 -> 101 swap", () => {
    expect(isSwapPartner({ bookingId: "b2", roomUnitId: "u101" }, "b1", "u101")).toBe(false);
  });

  it("is false for the dragged booking itself, for no bar, and when the dragged booking has no room yet", () => {
    expect(isSwapPartner({ bookingId: "b1", roomUnitId: "u102" }, "b1", "u101")).toBe(false);
    expect(isSwapPartner(null, "b1", "u101")).toBe(false);
    expect(isSwapPartner({ bookingId: "b2", roomUnitId: "u102" }, "b1", "")).toBe(false);
  });
});

describe("findClash", () => {
  const bookings = [
    { bookingId: "b1", roomUnitId: "u101", checkIn: "2026-10-01", checkOut: "2026-10-04" },
    { bookingId: "b2", roomUnitId: "u101", checkIn: "2026-10-05", checkOut: "2026-10-08" },
    { bookingId: "b3", roomUnitId: "u102", checkIn: "2026-10-01", checkOut: "2026-10-10" },
  ];

  it("finds the booking that holds a night of the new range in that room", () => {
    expect(findClash(bookings, "b1", "u101", "2026-10-03", "2026-10-06")?.bookingId).toBe("b2");
  });

  it("allows back-to-back stays: the departure day is free", () => {
    expect(findClash(bookings, "b1", "u101", "2026-10-04", "2026-10-05")).toBeUndefined();
  });

  it("ignores the booking being moved, other rooms and an unassigned target", () => {
    expect(findClash(bookings, "b1", "u101", "2026-10-02", "2026-10-03")).toBeUndefined();
    expect(findClash(bookings, "b1", "u102", "2026-10-11", "2026-10-12")).toBeUndefined();
    expect(findClash(bookings, "b1", null, "2026-10-01", "2026-10-10")).toBeUndefined();
  });
});

describe("grabDayOffset", () => {
  it("counts from the bar's left edge when the whole stay is on screen", () => {
    expect(grabDayOffset(120, 100, 88, "2026-11-22", "2026-11-21")).toBe(0);
    expect(grabDayOffset(300, 100, 88, "2026-11-22", "2026-11-21")).toBe(2);
  });

  it("adds the days of a stay that began before the first visible day - the bar is clipped there", () => {
    // Checked in on the 19th, the grid opens on the 21st: grabbing the first visible column is day 2 of the stay.
    expect(grabDayOffset(120, 100, 88, "2026-11-19", "2026-11-21")).toBe(2);
    expect(grabDayOffset(300, 100, 88, "2026-11-19", "2026-11-21")).toBe(4);
  });
});

describe("grabDayOffsetFromNight", () => {
  it("is the number of days from the real check-in to the grabbed night, however much of the bar is clipped", () => {
    expect(grabDayOffsetFromNight("2026-12-09", "2026-12-09")).toBe(0);
    // A stay from the 9th, the grid opens on the 10th: grabbing the first visible column is the stay's second night.
    expect(grabDayOffsetFromNight("2026-12-09", "2026-12-10")).toBe(1);
    expect(grabDayOffsetFromNight("2026-11-28", "2026-12-02")).toBe(4);
  });

  it("puts a drop on the 14th at 14 -> 15 for a one-night stay grabbed on its own night", () => {
    const offset = grabDayOffsetFromNight("2026-12-09", "2026-12-09")!;
    const checkIn = Date.parse("2026-12-14T00:00:00Z") - offset * 86_400_000;
    expect(new Date(checkIn).toISOString().slice(0, 10)).toBe("2026-12-14");
  });

  it("is null for unreadable dates", () => {
    expect(grabDayOffsetFromNight("", "2026-12-09")).toBeNull();
  });
});

describe("dropOutcomeMessage", () => {
  it("names both guests when a swap is refused for different room types", () => {
    expect(dropOutcomeMessage("swap-other-type", "Anna", "Boris")).toContain("Anna and Boris are in different room types");
  });

  it("says nothing was changed for a drop off the nights, and tells what to do instead", () => {
    const text = dropOutcomeMessage("outside", "Anna");
    expect(text).toContain("Nothing was changed");
    expect(text).toContain("swap");
  });

  it("says what stayed as it was for a resize and a selection, with nothing about swapping", () => {
    expect(dropOutcomeMessage("outside-resize", "Anna")).toContain("dates stay as they were");
    expect(dropOutcomeMessage("outside-select", "")).toContain("No booking was started");
    expect(dropOutcomeMessage("outside-resize", "Anna") + dropOutcomeMessage("outside-select", "")).not.toContain("swap");
  });

  it("has a sentence for every outcome - a drop never ends in nothing", () => {
    for (const kind of ["gone", "swap-other-type", "outside", "outside-resize", "outside-select", "interrupted"] as const) {
      expect(dropOutcomeMessage(kind, "Anna", "Boris").length).toBeGreaterThan(20);
    }
  });
});

describe("findOccupant", () => {
  const bars = [
    { bookingId: "b1", segmentId: "s1", roomId: "r", roomUnitId: "u101", guestName: "D", checkIn: "2026-12-01", checkOut: "2026-12-03" },
    { bookingId: "b2", segmentId: "s2", roomId: "r", roomUnitId: "u103", guestName: "E", checkIn: "2026-12-01", checkOut: "2026-12-03" },
  ];

  it("finds the booking on that night of that room - also when the dragged bar has the same dates", () => {
    expect(findOccupant(bars, "u101", "2026-12-02", "s2")?.guestName).toBe("D");
  });

  it("treats the departure day as free and ignores the dragged segment and an unassigned row", () => {
    expect(findOccupant(bars, "u101", "2026-12-03", "s2")).toBeUndefined();
    expect(findOccupant(bars, "u101", "2026-12-02", "s1")).toBeUndefined();
    expect(findOccupant(bars, "", "2026-12-02", "s2")).toBeUndefined();
  });
});

describe("barAgreesWithCell", () => {
  it("ignores a bar of another room that overlaps the pointer: a release on a free night there is a move", () => {
    expect(barAgreesWithCell("t204", "t205")).toBe(false);
  });
  it("accepts a bar in the row of the cell under the pointer, and any bar when there is no cell", () => {
    expect(barAgreesWithCell("t204", "t204")).toBe(true);
    expect(barAgreesWithCell("t204", undefined)).toBe(true);
    expect(barAgreesWithCell(undefined, "t204")).toBe(false);
  });
});

describe("isLaterDeparture", () => {
  const from = { checkIn: "2026-10-01", checkOut: "2026-10-04", roomUnitId: "u101" };

  it("is true for a departure moved later in the same room", () => {
    expect(isLaterDeparture(from, { ...from, checkOut: "2026-10-06" })).toBe(true);
  });

  it("is false for a shorter stay, another arrival, another room or no room", () => {
    expect(isLaterDeparture(from, { ...from, checkOut: "2026-10-03" })).toBe(false);
    expect(isLaterDeparture(from, { ...from, checkIn: "2026-10-02", checkOut: "2026-10-06" })).toBe(false);
    expect(isLaterDeparture(from, { ...from, checkOut: "2026-10-06", roomUnitId: "u102" })).toBe(false);
    expect(isLaterDeparture({ ...from, roomUnitId: null }, { ...from, checkOut: "2026-10-06", roomUnitId: null })).toBe(false);
  });
});

describe("a departed stay", () => {
  it("is named, whichever side of the drag it is", () => {
    expect(dropOutcomeMessage("departed", "Ann")).toContain("Ann has checked out");
    expect(dropOutcomeMessage("swap-departed", "Ben", "Ann")).toContain("Ann has checked out, so Ben can't swap");
  });
});
