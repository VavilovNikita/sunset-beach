import { describe, expect, it } from "vitest";
import {
  draftsToIssue,
  formFromPayslip,
  formatSlipAmount,
  hasUnsavedEdits,
  isValidPeriod,
  latestPeriod,
  linesOfSide,
  moveTemplateLine,
  payslipFieldErrors,
  periodLabel,
  periodRangeText,
  printableOfMonth,
  shiftPeriod,
  templateChanged,
  templateFormFrom,
  templateProblem,
  totalsView,
  updateBody,
} from "./payslips";
import { normalizeMoneyInput } from "./moneyInput";
import type { Payslip } from "./types";

function slip(overrides: Partial<Payslip> = {}): Payslip {
  return {
    id: "s1",
    employeeUserId: "u1",
    period: "2026-12",
    employeeName: "Eve Employee",
    title: "Pay Slip",
    companyNameTh: "-",
    addressTh: "-",
    addressEn: "-",
    status: "DRAFT",
    lines: [
      { id: "l1", side: "INCOME", position: 0, label: "Salary", displayLabel: "Salary", allowsNote: false, amount: "30000.00" },
      { id: "l2", side: "INCOME", position: 1, label: "Other", displayLabel: "Other", allowsNote: true, amount: "0.00" },
      { id: "l3", side: "DEDUCTION", position: 0, label: "Provident Fund", displayLabel: "Provident Fund", allowsNote: false, amount: "300.50" },
    ],
    totalIncome: "30000.00",
    totalDeduction: "300.50",
    netIncome: "29699.50",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("periodRangeText", () => {
  it("writes the first and last day of the month like the hotel's paper slip", () => {
    expect(periodRangeText("2026-12")).toBe("01-31 December 2026");
    expect(periodRangeText("2026-04")).toBe("01-30 April 2026");
    expect(periodRangeText("2026-01")).toBe("01-31 January 2026");
  });
  it("knows February, and the leap year", () => {
    expect(periodRangeText("2027-02")).toBe("01-28 February 2027");
    expect(periodRangeText("2028-02")).toBe("01-29 February 2028");
    expect(periodRangeText("2100-02")).toBe("01-28 February 2100"); // not a leap year
    expect(periodRangeText("2000-02")).toBe("01-29 February 2000");
  });
  it("hands back what it cannot read instead of inventing a month", () => {
    expect(periodRangeText("2026-13")).toBe("2026-13");
    expect(periodRangeText("garbage")).toBe("garbage");
  });
});

describe("period helpers", () => {
  it("labels, shifts across a year and stops one month ahead", () => {
    expect(periodLabel("2026-12")).toBe("December 2026");
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2027-01", -1)).toBe("2026-12");
    expect(shiftPeriod("2026-03", -14)).toBe("2025-01");
    expect(latestPeriod("2026-12")).toBe("2027-01");
    expect(isValidPeriod("2026-12")).toBe(true);
    expect(isValidPeriod("2026-00")).toBe(false);
    expect(isValidPeriod(null)).toBe(false);
  });
});

describe("formatSlipAmount", () => {
  it("prints '-' for nothing and #,##0.00 otherwise", () => {
    expect(formatSlipAmount("0.00")).toBe("-");
    expect(formatSlipAmount("")).toBe("-");
    expect(formatSlipAmount(undefined)).toBe("-");
    expect(formatSlipAmount("30000.00")).toBe("30,000.00");
    expect(formatSlipAmount("1234567.89")).toBe("1,234,567.89");
    expect(formatSlipAmount("750")).toBe("750.00");
    expect(formatSlipAmount("0.5")).toBe("0.50");
  });
});

describe("draftsToIssue", () => {
  it("counts the drafts only and names the ones that pay nothing", () => {
    const row = (employeeName: string, status: "DRAFT" | "ISSUED" | "VOID", netIncome: string) => ({ employeeName, status, netIncome });
    expect(draftsToIssue([row("A", "DRAFT", "100.00"), row("B", "DRAFT", "0.00"), row("C", "ISSUED", "0.00"), row("D", "VOID", "5.00")])).toEqual({
      count: 2,
      zeroNet: ["B"],
    });
    expect(draftsToIssue([])).toEqual({ count: 0, zeroNet: [] });
  });
});

describe("an amount that is not one", () => {
  it("is an unsaved edit and is never sent without its minus", () => {
    const saved = formFromPayslip(slip());
    const typed = { ...saved, lines: { ...saved.lines, l1: { amount: "-30000.00", note: "" } } };
    expect(hasUnsavedEdits(saved, typed)).toBe(true);
    expect(updateBody(slip(), typed).lines[0].amount).toBe("-30000.00");
  });
});

describe("unsaved edits -> no totals", () => {
  it("is not unsaved right after a load, and a zero line shows 0.00 (a fixed zero from the defaults is not lost)", () => {
    const form = formFromPayslip(slip());
    expect(form.lines.l2.amount).toBe("0.00");
    expect(hasUnsavedEdits(form, formFromPayslip(slip()))).toBe(false);
  });

  it("is unsaved after typing an amount, a name or a note", () => {
    const saved = formFromPayslip(slip());
    const typed = { ...saved, lines: { ...saved.lines, l1: { ...saved.lines.l1, amount: "31000" } } };
    expect(hasUnsavedEdits(saved, typed)).toBe(true);
    expect(hasUnsavedEdits(saved, { ...saved, employeeName: "Eve E." })).toBe(true);
    expect(hasUnsavedEdits(saved, { ...saved, lines: { ...saved.lines, l2: { amount: "", note: "uniform" } } })).toBe(true);
  });

  it("does not count the same figure written another way, or stray spaces", () => {
    const saved = formFromPayslip(slip());
    expect(hasUnsavedEdits(saved, { ...saved, lines: { ...saved.lines, l1: { amount: "30000", note: "" } } })).toBe(false);
    expect(hasUnsavedEdits(saved, { ...saved, lines: { ...saved.lines, l1: { amount: "30,000.00".replace(",", ""), note: "" } } })).toBe(false);
    expect(hasUnsavedEdits(saved, { ...saved, employeeName: "  Eve Employee " })).toBe(false);
    expect(hasUnsavedEdits(saved, { ...saved, lines: { ...saved.lines, l2: { amount: "0", note: "" } } })).toBe(false);
  });

  it("shows the server's totals when saved and the sentence - never a figure - when not", () => {
    const s = slip();
    expect(totalsView(s, false)).toEqual({ kind: "totals", totalIncome: "30000.00", totalDeduction: "300.50", netIncome: "29699.50" });
    expect(totalsView(s, true)).toEqual({ kind: "unsaved" });
  });
});

describe("updateBody", () => {
  it("sends every line once, a normalised amount, and a note only where the line takes one", () => {
    const s = slip();
    const form = formFromPayslip(s);
    form.lines.l1.amount = "31 000,5";
    form.lines.l2 = { amount: "100", note: " uniform " };
    form.lines.l3.note = "ignored";
    form.department = "  ";
    form.position = " Waiter ";
    const body = updateBody(s, form);
    expect(body.lines).toEqual([
      { id: "l1", amount: "31000.5", note: undefined },
      { id: "l2", amount: "100", note: "uniform" },
      { id: "l3", amount: "300.50", note: undefined },
    ]);
    expect(body.department).toBeUndefined();
    expect(body.position).toBe("Waiter");
    expect(body.employeeName).toBe("Eve Employee");
  });

  it("reuses the shared money normaliser rather than a copy of it", () => {
    const s = slip();
    const form = formFromPayslip(s);
    form.lines.l1.amount = "12 345,67";
    expect(updateBody(s, form).lines[0].amount).toBe(normalizeMoneyInput("12 345,67"));
  });
});

describe("payslipFieldErrors", () => {
  it("reads the server's field messages", () => {
    expect(payslipFieldErrors({ error: { formErrors: [], fieldErrors: { lines: ["The net income would be below zero"], employeeName: ["The name is required"] } } })).toEqual({
      lines: "The net income would be below zero",
      employeeName: "The name is required",
    });
    expect(payslipFieldErrors({ error: "Forbidden" })).toEqual({});
    expect(payslipFieldErrors(null)).toEqual({});
  });
});

describe("slip lists", () => {
  it("orders a side's lines and prints everything but void slips", () => {
    const s = slip();
    expect(linesOfSide(s, "INCOME").map((l) => l.label)).toEqual(["Salary", "Other"]);
    expect(linesOfSide(s, "DEDUCTION").map((l) => l.label)).toEqual(["Provident Fund"]);
    expect(printableOfMonth([{ status: "DRAFT" as const }, { status: "VOID" as const }, { status: "ISSUED" as const }])).toHaveLength(2);
  });
});

describe("the template form", () => {
  const settings = {
    title: "Pay Slip",
    companyNameTh: "บริษัท",
    addressTh: "ที่อยู่",
    addressEn: "Address",
    incomeLines: [{ label: "Salary", allowsNote: false }, { label: "Other", allowsNote: true }],
    deductionLines: [{ label: "Staff Meal", allowsNote: false }],
    updatedAt: "2026-12-01T00:00:00Z",
  };

  it("is unchanged until something is typed, and ignores spaces at the ends", () => {
    const saved = templateFormFrom(settings);
    expect(templateChanged(saved, templateFormFrom(settings))).toBe(false);
    const spaced = templateFormFrom(settings);
    spaced.incomeLines[0].label = "  Salary ";
    expect(templateChanged(saved, spaced)).toBe(false);
    spaced.incomeLines[0].label = "Basic pay";
    expect(templateChanged(saved, spaced)).toBe(true);
  });

  it("moves a line within the list and stays put at the ends", () => {
    expect(moveTemplateLine(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveTemplateLine(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveTemplateLine(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveTemplateLine(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("names the first thing the server would refuse", () => {
    expect(templateProblem(templateFormFrom(settings))).toBeNull();
    const noLines = templateFormFrom(settings);
    noLines.deductionLines = [];
    expect(templateProblem(noLines)).toMatch(/Deduction needs at least one line/);
    const blank = templateFormFrom(settings);
    blank.incomeLines[1].label = "   ";
    expect(templateProblem(blank)).toMatch(/no name/);
    const noTitle = templateFormFrom(settings);
    noTitle.title = " ";
    expect(templateProblem(noTitle)).toMatch(/required/);
  });
});
