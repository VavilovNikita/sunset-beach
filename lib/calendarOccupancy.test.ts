import { describe, expect, it } from "vitest";
import { dateOnlyUTC, toDateKey } from "./bookings";
import { bookingsInRow, buildOccupiedByUnit, clampSelectionEnd, daysBetween } from "./calendarOccupancy";

const d = (key: string) => dateOnlyUTC(key);

describe("daysBetween", () => {
  it("counts whole days, signed", () => {
    expect(daysBetween(d("2026-10-05"), d("2026-10-08"))).toBe(3);
    expect(daysBetween(d("2026-10-08"), d("2026-10-05"))).toBe(-3);
    expect(daysBetween(d("2026-10-05"), d("2026-10-05"))).toBe(0);
  });
  it("crosses month and year ends", () => {
    expect(daysBetween(d("2026-12-30"), d("2027-01-02"))).toBe(3);
    expect(daysBetween(d("2026-02-27"), d("2026-03-01"))).toBe(2);
  });
});

describe("buildOccupiedByUnit", () => {
  const base = { overstayUntil: undefined, waitingForRoomNight: undefined };
  it("marks the nights of a booking, not its departure day", () => {
    const map = buildOccupiedByUnit([{ ...base, roomUnitId: "u1", checkIn: "2026-10-05", checkOut: "2026-10-07" }], new Map());
    expect([...(map.get("u1") ?? [])].sort()).toEqual(["2026-10-05", "2026-10-06"]);
  });
  it("adds the overstay nights and the night of a guest waiting for a room", () => {
    const map = buildOccupiedByUnit(
      [
        { ...base, roomUnitId: "u1", checkIn: "2026-10-05", checkOut: "2026-10-07", overstayUntil: "2026-10-09" },
        { ...base, roomUnitId: "u2", checkIn: "2026-10-01", checkOut: "2026-10-02", waitingForRoomNight: "2026-10-04" },
      ],
      new Map()
    );
    expect([...(map.get("u1") ?? [])].sort()).toEqual(["2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08"]);
    expect([...(map.get("u2") ?? [])].sort()).toEqual(["2026-10-01", "2026-10-04"]);
  });
  it("ignores bookings with no room and includes blocks inclusive of their last day", () => {
    const blocks = new Map([["u3", [{ roomUnitId: "u3", fromDate: d("2026-10-10"), toDate: d("2026-10-11") }]]]);
    const map = buildOccupiedByUnit([{ ...base, roomUnitId: null, checkIn: "2026-10-05", checkOut: "2026-10-07" }], blocks as never);
    expect(map.has("undefined")).toBe(false);
    expect([...(map.get("u3") ?? [])].sort()).toEqual(["2026-10-10", "2026-10-11"]);
  });
});

describe("clampSelectionEnd", () => {
  const busy = new Set(["2026-10-08", "2026-10-02"]);
  const isFree = (date: Date) => !busy.has(toDateKey(date));
  it("runs to the hovered day when every night is free", () => {
    expect(toDateKey(clampSelectionEnd(isFree, d("2026-10-04"), d("2026-10-06")))).toBe("2026-10-06");
  });
  it("stops before an occupied night, forward and backward", () => {
    expect(toDateKey(clampSelectionEnd(isFree, d("2026-10-05"), d("2026-10-10")))).toBe("2026-10-07");
    expect(toDateKey(clampSelectionEnd(isFree, d("2026-10-05"), d("2026-09-29")))).toBe("2026-10-03");
  });
  it("stays on the start when hovering it or when the next night is taken", () => {
    expect(toDateKey(clampSelectionEnd(isFree, d("2026-10-05"), d("2026-10-05")))).toBe("2026-10-05");
    expect(toDateKey(clampSelectionEnd(isFree, d("2026-10-07"), d("2026-10-10")))).toBe("2026-10-07");
  });
});

describe("bookingsInRow", () => {
  const rows = [
    { segmentId: "s1", roomUnitId: "u1" },
    { segmentId: "s2", roomUnitId: "u2" },
    { segmentId: "s3", roomUnitId: undefined },
  ];
  it("is the row as saved with no move", () => {
    expect(bookingsInRow(rows, "u1", null).map((b) => b.segmentId)).toEqual(["s1"]);
    expect(bookingsInRow(rows, "", null).map((b) => b.segmentId)).toEqual(["s3"]);
  });
  it("shows the moved segment only in its target row", () => {
    const moving = { segmentId: "s1", roomUnitId: "u2" };
    expect(bookingsInRow(rows, "u1", moving).map((b) => b.segmentId)).toEqual([]);
    expect(bookingsInRow(rows, "u2", moving).map((b) => b.segmentId)).toEqual(["s1", "s2"]);
  });
});
