import { describe, expect, it } from "vitest";
import { chipAppearanceFor, classifyRosterDrop, groupByStaffArea, isValidSwapTarget, previousMonthRange, resolveShiftCodesForArea, rosterDisplayGroups, rosterDropProblem, staffAreaLabel, type RosterDragSource, type RosterDropTarget } from "./rosterGrid";
import type { ShiftCode, ShiftCodeKind, StaffArea } from "./types";

const source: RosterDragSource = { entryId: "e1", employeeUserId: "emp-1", date: "2026-09-10" };

function target(overrides: Partial<RosterDropTarget> = {}): RosterDropTarget {
  return { employeeUserId: "emp-1", date: "2026-09-11", entry: null, ...overrides };
}

describe("classifyRosterDrop — move", () => {
  it("same employee, different date, empty target: move", () => {
    expect(classifyRosterDrop(source, target())).toEqual({ kind: "move", entryId: "e1", date: "2026-09-11" });
  });

  it("same employee, same date (dropped back where it started): cancel", () => {
    expect(classifyRosterDrop(source, target({ date: "2026-09-10" }))).toEqual({ kind: "cancel" });
  });
});

describe("classifyRosterDrop — reassign", () => {
  it("different employee, same date, empty target: reassign", () => {
    expect(classifyRosterDrop(source, target({ employeeUserId: "emp-2", date: "2026-09-10" }))).toEqual({
      kind: "reassign",
      entryId: "e1",
      employeeUserId: "emp-2",
    });
  });
});

describe("classifyRosterDrop — swap", () => {
  it("dropped on another employee's occupied cell: swap, regardless of date", () => {
    const t = target({ employeeUserId: "emp-2", date: "2026-09-20", entry: { id: "e2", locked: false } });
    expect(classifyRosterDrop(source, t)).toEqual({ kind: "swap", entryId: "e1", otherEntryId: "e2" });
  });

  it("dropped on the same employee's own occupied cell elsewhere in the month: still a swap", () => {
    const t = target({ employeeUserId: "emp-1", date: "2026-09-25", entry: { id: "e2", locked: false } });
    expect(classifyRosterDrop(source, t)).toEqual({ kind: "swap", entryId: "e1", otherEntryId: "e2" });
  });

  it("dropped on itself: cancel", () => {
    const t = target({ entry: { id: "e1", locked: false } });
    expect(classifyRosterDrop(source, t)).toEqual({ kind: "cancel" });
  });

  it("dropped on a locked entry: cancel, never attempted as a swap", () => {
    const t = target({ employeeUserId: "emp-2", entry: { id: "e2", locked: true } });
    expect(classifyRosterDrop(source, t)).toEqual({ kind: "cancel" });
    expect(isValidSwapTarget(source, t)).toBe(false);
  });
});

describe("classifyRosterDrop — diagonal drop (both employee and date change)", () => {
  it("no single operation expresses both at once: cancel, not a guess", () => {
    const t = target({ employeeUserId: "emp-2", date: "2026-09-15" });
    expect(classifyRosterDrop(source, t)).toEqual({ kind: "cancel" });
  });
});

describe("rosterDropProblem", () => {
  it("says why a drop changed nothing", () => {
    expect(rosterDropProblem(source, null)).toContain("outside the days");
    expect(rosterDropProblem(source, target({ employeeUserId: "emp-2", date: "2026-09-15" }))).toContain("two moves");
    expect(rosterDropProblem(source, target({ employeeUserId: "emp-2", entry: { id: "e2", locked: true } }))).toContain("locked");
  });

  it("is silent when the shift was put back, or the drop opens a dialog", () => {
    expect(rosterDropProblem(source, target({ date: "2026-09-10" }))).toBeNull();
    expect(rosterDropProblem(source, target({ entry: { id: "e1", locked: false } }))).toBeNull();
    expect(rosterDropProblem(source, target())).toBeNull();
  });
});

function code(overrides: Partial<ShiftCode> = {}): ShiftCode {
  return {
    id: overrides.code ?? "code",
    staffArea: null,
    code: "9",
    startTime1: null,
    endTime1: null,
    startTime2: null,
    endTime2: null,
    countsAsWorked: true,
    isPaid: true,
    effectiveFrom: "2026-01-01",
    active: true,
    createdByEmail: "manager@example.com",
    createdAt: "2026-01-01T00:00:00Z",
    kind: null,
    suggestedKind: null,
    displayColor: null,
    suggestedColor: null,
    requiresCertificate: false,
    ...overrides,
  };
}

describe("chipAppearanceFor — displayColor set: solid fill for every kind, no border/hatch/glyph", () => {
  const displayColor = "#3366CC";
  const expectedRgb = "rgb(51, 102, 204)";

  it.each<[ShiftCodeKind, Partial<ShiftCode>]>([
    ["MORNING", { startTime1: "09:00", endTime1: "18:00" }],
    ["EVENING", { startTime1: "14:00", endTime1: "23:00" }],
    ["SPLIT", { startTime1: "07:00", endTime1: "11:00", startTime2: "17:00", endTime2: "21:00" }],
    ["OPEN_SCHEDULE", {}],
    ["ABSENCE", {}],
  ])("%s renders a plain solid fill with no border, hatch, or glyph", (kind, timeFields) => {
    const result = chipAppearanceFor(code({ kind, displayColor, ...timeFields }));
    expect(result).not.toBeNull();
    expect(result!.style.backgroundColor).toBe(expectedRgb);
    expect(result!.style.backgroundImage).toBeUndefined();
    expect(result!.style.border).toBeUndefined();
    expect(result!.glyph).toBeUndefined();
  });
});

describe("chipAppearanceFor — displayColor unset: unchanged per-kind rendering", () => {
  it("SPLIT still hatches between two neutral-scale bands", () => {
    const result = chipAppearanceFor(code({ kind: "SPLIT", startTime1: "07:00", startTime2: "17:00" }));
    expect(result!.style.backgroundImage).toContain("repeating-linear-gradient");
    expect(result!.style.backgroundColor).toBeUndefined();
  });

  it("OPEN_SCHEDULE stays transparent with a neutral border", () => {
    const result = chipAppearanceFor(code({ kind: "OPEN_SCHEDULE" }));
    expect(result!.style.backgroundColor).toBe("transparent");
    expect(result!.style.border).toBe("1px solid rgba(251,246,236,0.5)");
  });

  it("ABSENCE stays transparent with a dashed border and the '–' glyph", () => {
    const result = chipAppearanceFor(code({ kind: "ABSENCE" }));
    expect(result!.style.backgroundColor).toBe("transparent");
    expect(result!.style.border).toBe("1px dashed rgba(251,246,236,0.25)");
    expect(result!.glyph).toBe("–");
  });
});

describe("resolveShiftCodesForArea", () => {
  it("a shared code (staffArea: null) is available in any area", () => {
    const shared = code({ id: "shared-7", code: "7", staffArea: null });
    expect(resolveShiftCodesForArea([shared], "RESTAURANT")).toEqual([shared]);
    expect(resolveShiftCodesForArea([shared], "KITCHEN")).toEqual([shared]);
  });

  it("an area-scoped code only shows for its own area", () => {
    const restaurantOnly = code({ id: "restaurant-9", code: "9", staffArea: "RESTAURANT" });
    expect(resolveShiftCodesForArea([restaurantOnly], "RESTAURANT")).toEqual([restaurantOnly]);
    expect(resolveShiftCodesForArea([restaurantOnly], "KITCHEN")).toEqual([]);
  });

  it("an area-scoped code wins over a shared code of the same `code` string, for that area only", () => {
    const shared = code({ id: "shared-9", code: "9", staffArea: null });
    const restaurantOverride = code({ id: "restaurant-9", code: "9", staffArea: "RESTAURANT" });

    // Restaurant sees only the override, not both rows.
    expect(resolveShiftCodesForArea([shared, restaurantOverride], "RESTAURANT")).toEqual([restaurantOverride]);
    // Every other area still resolves to the shared row, untouched by the override.
    expect(resolveShiftCodesForArea([shared, restaurantOverride], "KITCHEN")).toEqual([shared]);
  });

  it("a shared code with no colliding override appears alongside an unrelated area-scoped code", () => {
    const sharedOp = code({ id: "shared-op", code: "OP", staffArea: null });
    const restaurant9 = code({ id: "restaurant-9", code: "9", staffArea: "RESTAURANT" });
    expect(resolveShiftCodesForArea([sharedOp, restaurant9], "RESTAURANT")).toEqual([restaurant9, sharedOp]);
  });
});

describe("isValidSwapTarget", () => {
  it("true for another employee's unlocked entry", () => {
    expect(isValidSwapTarget(source, target({ employeeUserId: "emp-2", entry: { id: "e2", locked: false } }))).toBe(true);
  });

  it("false for an empty cell", () => {
    expect(isValidSwapTarget(source, target())).toBe(false);
  });

  it("false for the dragged entry's own cell", () => {
    expect(isValidSwapTarget(source, target({ entry: { id: "e1", locked: false } }))).toBe(false);
  });
});

describe("groupByStaffArea", () => {
  const person = (id: string, staffArea: StaffArea | null) => ({ id, staffArea });

  it("departments in the Grid's order whatever order the people come in, 'No area set' last", () => {
    const result = groupByStaffArea([
      person("none", null),
      person("kitchen", "KITCHEN"),
      person("restaurant", "RESTAURANT"),
      person("housekeeping", "HOUSEKEEPING"),
      person("maintenance", "MAINTENANCE"),
      person("front", "FRONT_OFFICE"),
      person("admin", "ADMIN"),
    ]);
    expect(result.map((g) => staffAreaLabel(g.area))).toEqual([
      "Admin",
      "Front office",
      "Maintenance",
      "Housekeeping",
      "Restaurant",
      "Kitchen",
      "No area set",
    ]);
  });

  it("leaves out a department nobody belongs to, 'No area set' included", () => {
    const result = groupByStaffArea([person("k", "KITCHEN"), person("a", "ADMIN")]);
    expect(result.map((g) => g.area)).toEqual(["ADMIN", "KITCHEN"]);
    expect(groupByStaffArea([])).toEqual([]);
  });

  it("keeps the given order inside a department", () => {
    const result = groupByStaffArea([person("b", "KITCHEN"), person("x", null), person("a", "KITCHEN")]);
    expect(result.map((g) => g.employees.map((e) => e.id))).toEqual([["b", "a"], ["x"]]);
  });
});

describe("rosterDisplayGroups", () => {
  const groups = [
    { area: "KITCHEN" as const, employees: [{ id: "k1" }, { id: "k2" }] },
    { area: "RESTAURANT" as const, employees: [{ id: "s1" }] },
    { area: "FRONT_OFFICE" as const, employees: [] },
  ];

  it("keeps a department whose every employee has no shifts, with an explicit hidden count, instead of dropping it", () => {
    const result = rosterDisplayGroups(groups, new Set(["k1"]), false);
    expect(result).toEqual([
      { area: "KITCHEN", employees: [{ id: "k1" }], hiddenEmployeeCount: 1 },
      { area: "RESTAURANT", employees: [], hiddenEmployeeCount: 1 },
    ]);
  });

  it("shows everyone when asked to", () => {
    const result = rosterDisplayGroups(groups, new Set(), true);
    expect(result.map((g) => [g.area, g.employees.length, g.hiddenEmployeeCount])).toEqual([
      ["KITCHEN", 2, 0],
      ["RESTAURANT", 1, 0],
    ]);
  });
});

describe("previousMonthRange", () => {
  it("is the whole month before", () => {
    expect(previousMonthRange(2026, 10)).toEqual({ from: "2026-09-01", to: "2026-09-30" });
  });

  it("wraps into December of the previous year", () => {
    expect(previousMonthRange(2027, 1)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("knows a leap February", () => {
    expect(previousMonthRange(2028, 3)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});

import { coverageWarningFor, datesOfMonth, isPlannedDayOff, describeShiftHours, endsNextDay, isWeekendDate, weekdayAbbrFor } from "./rosterGrid";

describe("grid maths", () => {
  it("lists every date of a month, leap February included", () => {
    expect(datesOfMonth(2026, 2)).toHaveLength(28);
    expect(datesOfMonth(2028, 2)).toHaveLength(29);
    expect(datesOfMonth(2026, 10)[0]).toBe("2026-10-01");
    expect(datesOfMonth(2026, 12).at(-1)).toBe("2026-12-31");
  });
  it("names the weekday and flags weekends without shifting the day", () => {
    expect(weekdayAbbrFor("2026-12-19")).toBe("Sat");
    expect(weekdayAbbrFor("2026-12-20")).toBe("Sun");
    expect(weekdayAbbrFor("2026-12-21")).toBe("Mon");
    expect(isWeekendDate("2026-12-19")).toBe(true);
    expect(isWeekendDate("2026-12-20")).toBe(true);
    expect(isWeekendDate("2026-12-21")).toBe(false);
  });
  it("describes a shift's hours", () => {
    expect(describeShiftHours({ startTime1: null, countsAsWorked: true, kind: "OPEN_SCHEDULE" } as never)).toBe("Open schedule");
    expect(describeShiftHours({ startTime1: null, countsAsWorked: false, kind: "ABSENCE" } as never)).toBe("Absence");
    expect(describeShiftHours({ startTime1: null, countsAsWorked: false, kind: null } as never)).toBe("Absence");
    expect(describeShiftHours({ startTime1: "09:00", endTime1: "18:00", startTime2: null } as never)).toBe("09:00–18:00");
    expect(describeShiftHours({ startTime1: "07:00", endTime1: "11:00", startTime2: "15:00", endTime2: "19:00" } as never)).toBe("07:00–11:00, 15:00–19:00");
  });
  it("says when a shift ends the next day", () => {
    expect(describeShiftHours({ startTime1: "22:00", endTime1: "06:00", startTime2: null } as never)).toBe("22:00–06:00 (next day)");
    expect(describeShiftHours({ startTime1: "11:00", endTime1: "15:00", startTime2: "18:00", endTime2: "00:30" } as never)).toBe("11:00–15:00, 18:00–00:30 (next day)");
    expect(endsNextDay("22:00", "00:00")).toBe(true);
    expect(endsNextDay("09:00", "18:00")).toBe(false);
    expect(endsNextDay("09:00", "09:00")).toBe(false);
    expect(endsNextDay("22:00", "")).toBe(false);
  });
  it("finds the coverage warning for an area and day", () => {
    const w = [{ staffArea: "KITCHEN", date: "2026-10-05" }, { staffArea: "RESTAURANT", date: "2026-10-05" }] as never;
    expect(coverageWarningFor(w, "RESTAURANT", "2026-10-05")).toBe((w as unknown[])[1]);
    expect(coverageWarningFor(w, "KITCHEN", "2026-10-06")).toBeNull();
  });
  it("calls an empty day a day off only while the month is planned around it", () => {
    expect(isPlannedDayOff("2027-01-03", "2027-01-20")).toBe(true);
    expect(isPlannedDayOff("2027-01-26", "2027-01-20")).toBe(true);
    expect(isPlannedDayOff("2027-01-27", "2027-01-20")).toBe(false);
    expect(isPlannedDayOff("2027-01-03", null)).toBe(false);
  });
});
