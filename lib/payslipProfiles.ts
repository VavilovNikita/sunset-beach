// Pure rules of the "Employees" tab and of "Save as employee defaults" (Staff -> Payslips): how a profile becomes the
// form's fields, whether the form differs from what was saved, what goes in the PUT body, how the template's lines and
// the lines the template no longer has are listed, and which lines the save dialog pre-ticks. Standard amounts are
// typed inputs; nothing here adds money up.
import { parseStrictMoneyInput } from "@/lib/moneyInput";
import type { Payslip, PayslipPrefillSource, PayslipProfile, PayslipProfileOverview, PayslipSide } from "@/lib/types";

export const profileKey = (side: PayslipSide, label: string) => `${side}|${label}`;

export type ProfileForm = {
  displayName: string;
  department: string;
  position: string;
  joinDate: string;
  codeName: string;
  // By side|label. An absent or empty entry is "no standard amount"; "0" is a standard amount of zero.
  amounts: Record<string, string>;
};

export function formFromProfile(profile: PayslipProfile): ProfileForm {
  return {
    displayName: profile.displayName ?? "",
    department: profile.department ?? "",
    position: profile.position ?? "",
    joinDate: profile.joinDate ?? "",
    codeName: profile.codeName ?? "",
    amounts: Object.fromEntries(profile.standardLines.map((l) => [profileKey(l.side, l.label), l.amount])),
  };
}

const norm = (value: string) => value.trim();

// Empty is "none" and differs from zero here (unlike on a slip, where an empty line is zero); "1000" and "1000.00" are one figure.
function sameStandardAmount(a: string | undefined, b: string | undefined): boolean {
  const x = parseStrictMoneyInput(a ?? "").value;
  const y = parseStrictMoneyInput(b ?? "").value;
  if (x === "" || y === "") return x === y;
  return Number(x) === Number(y);
}

export function profileDirty(saved: ProfileForm, typed: ProfileForm): boolean {
  if (norm(saved.displayName) !== norm(typed.displayName)) return true;
  if (norm(saved.department) !== norm(typed.department)) return true;
  if (norm(saved.position) !== norm(typed.position)) return true;
  if (norm(saved.joinDate) !== norm(typed.joinDate)) return true;
  if (norm(saved.codeName) !== norm(typed.codeName)) return true;
  const keys = new Set([...Object.keys(saved.amounts), ...Object.keys(typed.amounts)]);
  for (const key of Array.from(keys)) {
    if (!sameStandardAmount(saved.amounts[key], typed.amounts[key])) return true;
  }
  return false;
}

export type ProfileRow = { side: PayslipSide; label: string; key: string; inTemplate: boolean };

// The rows of the amounts columns of one side: the template's lines in order, then - last, said to be outside the
// template - the standard amounts whose label the template no longer has.
export function profileRows(overview: Pick<PayslipProfileOverview, "incomeLines" | "deductionLines">, profile: PayslipProfile, side: PayslipSide): ProfileRow[] {
  const template = side === "INCOME" ? overview.incomeLines : overview.deductionLines;
  const rows: ProfileRow[] = [];
  const seen = new Set<string>();
  for (const line of template) {
    const key = profileKey(side, line.label);
    if (seen.has(key)) continue; // a label twice in the template has one standard amount
    seen.add(key);
    rows.push({ side, label: line.label, key, inTemplate: true });
  }
  for (const line of profile.standardLines) {
    const key = profileKey(line.side, line.label);
    if (line.side === side && !seen.has(key)) {
      seen.add(key);
      rows.push({ side, label: line.label, key, inTemplate: false });
    }
  }
  return rows;
}

// The PUT body: texts trimmed (blank is left out and so cleared), a standard amount only where something is typed.
export function profileInput(form: ProfileForm) {
  const text = (v: string) => (v.trim() === "" ? undefined : v.trim());
  const standardLines = Object.entries(form.amounts)
    .map(([key, typed]) => ({ key, amount: parseStrictMoneyInput(typed).value }))
    .filter((l) => l.amount !== "")
    .map((l) => {
      const cut = l.key.indexOf("|");
      return { side: l.key.slice(0, cut) as PayslipSide, label: l.key.slice(cut + 1), amount: l.amount };
    });
  return {
    displayName: text(form.displayName),
    department: text(form.department),
    position: text(form.position),
    joinDate: text(form.joinDate),
    codeName: text(form.codeName),
    standardLines,
  };
}

// "3 fixed amounts" for the table; the ones the template no longer has are said separately, because they do nothing.
export function fixedAmountsSummary(profile: Pick<PayslipProfile, "standardLines">): string {
  const active = profile.standardLines.filter((l) => l.inTemplate).length;
  const orphan = profile.standardLines.length - active;
  const parts: string[] = [];
  if (active > 0 || orphan === 0) parts.push(active === 0 ? "—" : `${active} fixed amount${active === 1 ? "" : "s"}`);
  if (orphan > 0) parts.push(`${orphan} not in the template`);
  return parts.join(", ");
}

// The lines of a slip the save dialog ticks at first: those that are already standard amounts of the employee.
export function defaultFixedKeys(slip: Pick<Payslip, "lines">, profile: Pick<PayslipProfile, "standardLines"> | null): string[] {
  if (!profile) return [];
  const standard = new Set(profile.standardLines.map((l) => profileKey(l.side, l.label)));
  return slip.lines.map((l) => profileKey(l.side, l.label)).filter((key, i, all) => standard.has(key) && all.indexOf(key) === i);
}

// The body of POST /payslips/{id}/save-as-profile: the ticked lines, once each, in the slip's order.
export function fixedLinesBody(slip: Pick<Payslip, "lines">, ticked: Iterable<string>) {
  const wanted = new Set(ticked);
  const seen = new Set<string>();
  const fixedLines: { side: PayslipSide; label: string }[] = [];
  for (const line of slip.lines) {
    const key = profileKey(line.side, line.label);
    if (wanted.has(key) && !seen.has(key)) {
      seen.add(key);
      fixedLines.push({ side: line.side, label: line.label });
    }
  }
  return { fixedLines };
}

export const PREFILL_TEXT: Record<PayslipPrefillSource, string> = {
  EMPLOYEE_DEFAULTS: "employee defaults",
  PREVIOUS_SLIP: "the employee's previous slip",
  EMPLOYEE_RECORD: "the employee record",
};

export function isPrefillSource(value: string | null | undefined): value is PayslipPrefillSource {
  return value === "EMPLOYEE_DEFAULTS" || value === "PREVIOUS_SLIP" || value === "EMPLOYEE_RECORD";
}

export const PROFILE_TABS = [
  { key: "slips", label: "Payslips" },
  { key: "employees", label: "Employees" },
] as const;
type PayslipTabKey = (typeof PROFILE_TABS)[number]["key"];

export function parsePayslipTab(value: string | null | undefined): PayslipTabKey {
  return value === "employees" ? "employees" : "slips";
}
