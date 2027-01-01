import { describe, expect, it } from "vitest";
import { keptReasonLabel, missingDaysText, occurrencesLabel, peopleInFile, replaceQuestion, replaceResultText, replaceSummary } from "@/lib/rosterImportReplace";
import type { RosterImportPreview, RosterImportResult } from "@/lib/types";

const names = [
  { rawName: "Alice", occurrences: 20, mapped: true, employeeUserId: "u1", employeeName: "Alice" },
  { rawName: "Alice K.", occurrences: 3, mapped: true, employeeUserId: "u1", employeeName: "Alice" },
  { rawName: "Bob", occurrences: 18, mapped: true, employeeUserId: "u2", employeeName: "Bob" },
  { rawName: "Eve", occurrences: 2, mapped: false },
] as RosterImportPreview["names"];

const preview = {
  year: 2026,
  month: 12,
  names,
  entriesToCreate: 7,
  entriesToRemove: 5,
  entriesUnchanged: 40,
  kept: [{}, {}, {}],
} as unknown as RosterImportPreview;

describe("missingDaysText", () => {
  it("names the days as ranges", () => {
    expect(missingDaysText([16, 17, 18, 31])).toBe("Days 16-18, 31 are not in the file (the sheet has no column for them): their shifts stay as they are.");
    expect(missingDaysText([31])).toBe("Day 31 is not in the file (the sheet has no column for it): its shifts stay as they are.");
  });
});

describe("replace month wording", () => {
  it("summarises the diff", () => {
    expect(replaceSummary(preview)).toBe("7 to add, 5 to remove, 40 unchanged, 3 kept");
  });

  it("counts a person once however many spellings map to them, and not an unmapped name", () => {
    expect(peopleInFile(names)).toBe(2);
  });

  it("asks the confirmation question with the month and the numbers", () => {
    expect(replaceQuestion(preview)).toBe("Replace Dec 2026 for 2 people: remove 5 shifts, add 7?");
    expect(replaceQuestion({ ...preview, names: names.slice(0, 1), entriesToRemove: 1 })).toBe(
      "Replace Dec 2026 for 1 person: remove 1 shift, add 7?"
    );
  });

  it("reports the result", () => {
    const r = { year: 2026, month: 12, created: 7, skippedCollisions: 0, removed: 5, unchanged: 40, kept: 3 } as RosterImportResult;
    expect(replaceResultText(r)).toBe("Replaced December 2026: 7 created, 5 removed, 40 unchanged, 3 kept");
  });

  it("names the reasons", () => {
    expect(keptReasonLabel("LOCKED")).toBe("Locked");
    expect(keptReasonLabel("SICK_LEAVE")).toBe("Sick leave");
    expect(keptReasonLabel("INACTIVE")).toBe("Deactivated");
  });

  it("says no shifts for a name with an empty row", () => {
    expect(occurrencesLabel(0)).toBe("no shifts this month");
    expect(occurrencesLabel(12)).toBe("× 12");
  });
});
