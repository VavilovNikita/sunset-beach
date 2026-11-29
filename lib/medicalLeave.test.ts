import { describe, expect, it } from "vitest";
import {
  certificateCodes,
  datesOfPeriod,
  fileCountLabel,
  filesProblem,
  medicalFormError,
  monthsOfPeriod,
  noteProblem,
  periodProblem,
  sickCellActions,
  sickLeavePreview,
  sickLeaveRange,
  uncoveredSickDays,
} from "./medicalLeave";
import type { ShiftCode, StaffArea } from "./types";

function code(id: string, name: string, requiresCertificate: boolean, extra: Partial<ShiftCode> = {}): ShiftCode {
  return { id, code: name, requiresCertificate, active: true, staffArea: null, ...extra } as ShiftCode;
}

const MC = code("mc", "MC", true);
const OLD_MC = code("mc-old", "MC", true, { active: false });
const SHIFT = code("nine", "9", false);

function entry(date: string, shiftCode: ShiftCode, extra: { employeeUserId?: string; locked?: boolean; certificateId?: string | null } = {}) {
  const employeeUserId = extra.employeeUserId ?? "eve";
  return { employeeUserId, employeeName: employeeUserId, date, shiftCode, locked: extra.locked ?? false, certificateId: extra.certificateId };
}

describe("sickCellActions", () => {
  const hr = { canRecord: true, mayHandleFiles: true, employeeActive: true };
  const manager = { canRecord: true, mayHandleFiles: false, employeeActive: true };

  it("offers sick leave on a free day and on a shift to whoever may record it", () => {
    expect(sickCellActions({ ...hr, entry: null })).toEqual({ markSick: true, removeSick: false, attachCertificate: false, viewCertificate: false });
    expect(sickCellActions({ ...manager, entry: entry("2026-12-03", SHIFT, { locked: true }) }).markSick).toBe(true);
    expect(sickCellActions({ canRecord: false, mayHandleFiles: false, employeeActive: true, entry: null }).markSick).toBe(false);
  });

  it("offers removal and attaching on a sick day without a certificate", () => {
    expect(sickCellActions({ ...hr, entry: entry("2026-12-03", MC) })).toEqual({
      markSick: false,
      removeSick: true,
      attachCertificate: true,
      viewCertificate: false,
    });
  });

  it("gives a manager without HR no upload, but lets them see that a certificate exists", () => {
    expect(sickCellActions({ ...manager, entry: entry("2026-12-03", MC) }).attachCertificate).toBe(false);
    expect(sickCellActions({ ...manager, entry: entry("2026-12-03", MC, { certificateId: "c1" }) }).viewCertificate).toBe(true);
  });

  it("removes no locked day, and marks nothing for a deactivated employee", () => {
    expect(sickCellActions({ ...hr, entry: entry("2026-12-03", MC, { locked: true }) }).removeSick).toBe(false);
    const gone = { ...hr, employeeActive: false };
    expect(sickCellActions({ ...gone, entry: null }).markSick).toBe(false);
    expect(sickCellActions({ ...gone, entry: entry("2026-12-03", MC) })).toMatchObject({ removeSick: true, attachCertificate: true });
  });
});

describe("certificateCodes", () => {
  it("lists current codes that need a certificate, an area's own beating a shared one", () => {
    const shared = code("s", "MC", true);
    const kitchen = code("k", "MC", true, { staffArea: "KITCHEN" as StaffArea });
    expect(certificateCodes([shared, kitchen, SHIFT, OLD_MC], "KITCHEN").map((c) => c.id)).toEqual(["k"]);
    expect(certificateCodes([shared, SHIFT, OLD_MC], "RESTAURANT").map((c) => c.id)).toEqual(["s"]);
    expect(certificateCodes([shared, SHIFT], null).map((c) => c.id)).toEqual(["s"]);
    expect(certificateCodes([SHIFT], null)).toEqual([]);
  });
});

describe("sickLeaveRange", () => {
  const month = [
    entry("2026-12-02", SHIFT),
    entry("2026-12-03", MC),
    entry("2026-12-04", MC),
    entry("2026-12-05", OLD_MC),
    entry("2026-12-07", MC),
    entry("2026-12-06", MC, { employeeUserId: "someone-else" }),
  ];

  it("extends over the same employee's neighbouring sick days only", () => {
    expect(sickLeaveRange(month, "eve", "2026-12-04")).toEqual({ from: "2026-12-03", to: "2026-12-05" });
    expect(sickLeaveRange(month, "eve", "2026-12-07")).toEqual({ from: "2026-12-07", to: "2026-12-07" });
  });

  it("is just the clicked day when that day is not sick leave", () => {
    expect(sickLeaveRange(month, "eve", "2026-12-02")).toEqual({ from: "2026-12-02", to: "2026-12-02" });
    expect(sickLeaveRange(month, "eve", "2026-12-10")).toEqual({ from: "2026-12-10", to: "2026-12-10" });
  });

  it("crosses a month's end when both days are on screen", () => {
    expect(sickLeaveRange([entry("2026-11-30", MC), entry("2026-12-01", MC)], "eve", "2026-12-01")).toEqual({
      from: "2026-11-30",
      to: "2026-12-01",
    });
  });
});

describe("periods", () => {
  it("takes 1 to 90 days, in order", () => {
    expect(periodProblem("2026-12-01", "2026-12-01")).toBeNull();
    expect(periodProblem("2026-12-01", "2027-02-28")).toBeNull();
    expect(periodProblem("2026-12-01", "2027-03-01")?.field).toBe("toDate");
    expect(periodProblem("2026-12-02", "2026-12-01")?.field).toBe("toDate");
    expect(periodProblem("", "2026-12-01")?.field).toBe("fromDate");
    expect(datesOfPeriod("2026-12-01", "2099-01-01")).toEqual([]);
    expect(datesOfPeriod("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("names the months it touches", () => {
    expect(monthsOfPeriod("2026-12-30", "2027-01-02")).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
    ]);
  });
});

describe("sickLeavePreview", () => {
  it("says what happens to each day, the way the server does it", () => {
    const entries = [entry("2026-12-02", SHIFT), entry("2026-12-03", SHIFT, { locked: true }), entry("2026-12-04", MC), entry("2026-12-05", OLD_MC)];
    expect(sickLeavePreview(entries, "eve", "2026-12-01", "2026-12-05", MC)).toEqual([
      { date: "2026-12-01", change: "new" },
      { date: "2026-12-02", change: "replace", code: "9", locked: false },
      { date: "2026-12-03", change: "replace", code: "9", locked: true },
      { date: "2026-12-04", change: "same" },
      { date: "2026-12-05", change: "same" },
    ]);
  });

  it("ignores other people's days", () => {
    expect(sickLeavePreview([entry("2026-12-02", SHIFT, { employeeUserId: "x" })], "eve", "2026-12-02", "2026-12-02", MC)).toEqual([
      { date: "2026-12-02", change: "new" },
    ]);
  });
});

describe("filesProblem and noteProblem", () => {
  const file = (name: string, size = 10, type = "") => ({ name, size, type });

  it("refuses too many, too large, empty and other formats before sending", () => {
    expect(filesProblem([file("a.PDF"), file("b.jpeg"), file("c.png"), file("scan", 10, "image/png")])).toBeNull();
    expect(filesProblem(Array.from({ length: 6 }, (_, i) => file(`${i}.pdf`)))).toContain("At most 5");
    expect(filesProblem([file("a.pdf", 10 * 1024 * 1024)])).toBeNull();
    expect(filesProblem([file("a.pdf", 10 * 1024 * 1024 + 1)])).toContain("larger than 10 MB");
    expect(filesProblem([file("a.pdf", 0)])).toContain("empty");
    expect(filesProblem([file("a.docx", 10, "application/msword")])).toContain("not a PDF, JPG or PNG");
  });

  it("counts a note after trimming", () => {
    expect(noteProblem(`  ${"x".repeat(300)}  `)).toBeNull();
    expect(noteProblem("x".repeat(301))).not.toBeNull();
  });
});

describe("medicalFormError", () => {
  it("puts a refusal beside the field the server names", () => {
    const body = { error: { formErrors: [], fieldErrors: { files: ["File 2 of 2 is not a PDF, JPEG or PNG"] } } };
    expect(medicalFormError("x", body)).toEqual({ field: "files", message: "File 2 of 2 is not a PDF, JPEG or PNG" });
  });

  it("keeps anything else as a message about the whole save", () => {
    expect(medicalFormError("The roster changed", { error: "The roster changed" })).toEqual({ field: null, message: "The roster changed" });
    expect(medicalFormError("No connection", null)).toEqual({ field: null, message: "No connection" });
  });
});

describe("fileCountLabel", () => {
  it("counts files in words", () => {
    expect(fileCountLabel(1)).toBe("1 file");
    expect(fileCountLabel(3)).toBe("3 files");
  });
});

describe("uncoveredSickDays", () => {
  it("lists sick days with no certificate, by employee and date", () => {
    const rows = uncoveredSickDays([
      entry("2026-12-05", MC, { employeeUserId: "bo" }),
      entry("2026-12-02", MC, { employeeUserId: "bo" }),
      entry("2026-12-03", MC, { employeeUserId: "al", certificateId: "c1" }),
      entry("2026-12-04", MC, { employeeUserId: "al", certificateId: null }),
      entry("2026-12-04", SHIFT, { employeeUserId: "cy" }),
    ]);
    expect(rows.map((r) => [r.employeeName, r.days.map((d) => d.date)])).toEqual([
      ["al", ["2026-12-04"]],
      ["bo", ["2026-12-02", "2026-12-05"]],
    ]);
  });
});
