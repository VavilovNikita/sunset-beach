import { describe, expect, it } from "vitest";
import {
  defaultFixedKeys,
  fixedAmountsSummary,
  fixedLinesBody,
  formFromProfile,
  parsePayslipTab,
  profileDirty,
  profileInput,
  profileKey,
  profileRows,
} from "./payslipProfiles";
import type { Payslip, PayslipProfile } from "./types";

function profile(overrides: Partial<PayslipProfile> = {}): PayslipProfile {
  return {
    employeeUserId: "u1",
    employeeName: "Eve Employee",
    active: true,
    hasProfile: true,
    displayName: "Mr.Eve Example",
    department: "F&B Dept.",
    position: null,
    joinDate: "2026-05-01",
    codeName: "Eve",
    standardLines: [
      { side: "INCOME", label: "Salary", amount: "30000.00", inTemplate: true },
      { side: "DEDUCTION", label: "Social Security", amount: "750.00", inTemplate: true },
      { side: "INCOME", label: "Legacy", amount: "10.00", inTemplate: false },
    ],
    ...overrides,
  };
}

const template = {
  incomeLines: [
    { label: "Salary", allowsNote: false },
    { label: "Tip", allowsNote: false },
  ],
  deductionLines: [{ label: "Social Security", allowsNote: false }],
};

function slip(): Pick<Payslip, "lines"> {
  return {
    lines: [
      { id: "a", side: "INCOME", position: 0, label: "Salary", displayLabel: "Salary", allowsNote: false, amount: "25000.00" },
      { id: "b", side: "INCOME", position: 1, label: "Tip", displayLabel: "Tip", allowsNote: false, amount: "0.00" },
      { id: "c", side: "DEDUCTION", position: 0, label: "Social Security", displayLabel: "Social Security", allowsNote: false, amount: "750.00" },
    ],
  };
}

describe("profile form", () => {
  it("is not dirty right after a load, and null fields show empty", () => {
    const form = formFromProfile(profile());
    expect(form.position).toBe("");
    expect(profileDirty(form, formFromProfile(profile()))).toBe(false);
  });

  it("is dirty after a text, a new amount or a cleared amount", () => {
    const saved = formFromProfile(profile());
    expect(profileDirty(saved, { ...saved, department: "Kitchen Dept." })).toBe(true);
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [profileKey("INCOME", "Tip")]: "50" } })).toBe(true);
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [profileKey("INCOME", "Salary")]: "" } })).toBe(true);
  });

  it("does not count stray spaces or the same figure written another way", () => {
    const saved = formFromProfile(profile());
    expect(profileDirty(saved, { ...saved, department: "  F&B Dept. " })).toBe(false);
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [profileKey("INCOME", "Salary")]: "30000" } })).toBe(false);
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [profileKey("INCOME", "Salary")]: "30000,00" } })).toBe(false);
  });

  it("tells an empty field (no standard amount) from a typed zero", () => {
    const saved = formFromProfile(profile());
    const tip = profileKey("INCOME", "Tip");
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [tip]: "0" } })).toBe(true);
    expect(profileDirty(saved, { ...saved, amounts: { ...saved.amounts, [tip]: "" } })).toBe(false);
  });
});

describe("profileInput", () => {
  it("trims texts, leaves a blank one out and sends only the amounts that are typed", () => {
    const form = formFromProfile(profile());
    form.department = "  Kitchen  ";
    form.codeName = "   ";
    form.amounts[profileKey("INCOME", "Tip")] = "";
    form.amounts[profileKey("DEDUCTION", "Over- OC")] = "12,5";
    const body = profileInput(form);
    expect(body.department).toBe("Kitchen");
    expect(body.codeName).toBeUndefined();
    expect(body.displayName).toBe("Mr.Eve Example");
    expect(body.standardLines).toContainEqual({ side: "INCOME", label: "Salary", amount: "30000.00" });
    expect(body.standardLines).toContainEqual({ side: "DEDUCTION", label: "Over- OC", amount: "12.5" });
    expect(body.standardLines.find((l) => l.label === "Tip")).toBeUndefined();
  });

  it("keeps a label with a bar in it intact", () => {
    const form = formFromProfile(profile({ standardLines: [] }));
    form.amounts[profileKey("INCOME", "A|B")] = "5";
    expect(profileInput(form).standardLines).toEqual([{ side: "INCOME", label: "A|B", amount: "5" }]);
  });
});

describe("profileRows", () => {
  it("lists the template's lines in order, then the ones the template no longer has", () => {
    const rows = profileRows(template, profile(), "INCOME");
    expect(rows.map((r) => [r.label, r.inTemplate])).toEqual([
      ["Salary", true],
      ["Tip", true],
      ["Legacy", false],
    ]);
    expect(profileRows(template, profile(), "DEDUCTION").map((r) => r.label)).toEqual(["Social Security"]);
  });

  it("lists a label once even if the template repeats it", () => {
    const twice = { incomeLines: [{ label: "Other", allowsNote: true }, { label: "Other", allowsNote: true }], deductionLines: [] };
    expect(profileRows(twice, profile({ standardLines: [] }), "INCOME")).toHaveLength(1);
  });
});

describe("fixedAmountsSummary", () => {
  it("counts the lines that apply and names the ones that do nothing", () => {
    expect(fixedAmountsSummary(profile())).toBe("2 fixed amounts, 1 not in the template");
    expect(fixedAmountsSummary(profile({ standardLines: [profile().standardLines[0]] }))).toBe("1 fixed amount");
    expect(fixedAmountsSummary(profile({ standardLines: [] }))).toBe("—");
    expect(fixedAmountsSummary(profile({ standardLines: [{ side: "INCOME", label: "Old", amount: "1.00", inTemplate: false }] }))).toBe("1 not in the template");
  });
});

describe("save as employee defaults", () => {
  it("pre-ticks the lines already in the profile, and none without one", () => {
    expect(defaultFixedKeys(slip(), profile())).toEqual([profileKey("INCOME", "Salary"), profileKey("DEDUCTION", "Social Security")]);
    expect(defaultFixedKeys(slip(), null)).toEqual([]);
  });

  it("sends the ticked lines once each, in the slip's order", () => {
    const body = fixedLinesBody(slip(), [profileKey("DEDUCTION", "Social Security"), profileKey("INCOME", "Salary"), profileKey("INCOME", "Nope")]);
    expect(body.fixedLines).toEqual([
      { side: "INCOME", label: "Salary" },
      { side: "DEDUCTION", label: "Social Security" },
    ]);
    expect(fixedLinesBody(slip(), []).fixedLines).toEqual([]);
  });
});

describe("parsePayslipTab", () => {
  it("falls back to the payslips tab", () => {
    expect(parsePayslipTab("employees")).toBe("employees");
    expect(parsePayslipTab("slips")).toBe("slips");
    expect(parsePayslipTab("garbage")).toBe("slips");
    expect(parsePayslipTab(undefined)).toBe("slips");
  });
});
