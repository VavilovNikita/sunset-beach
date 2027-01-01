// Pure rules of the payslip screens (Staff -> Payslips): the month wording, how a typed slip becomes the PATCH body,
// and "are there unsaved edits" - the one thing the editor needs to know before it may show totals. Nothing here adds
// money up: the totals on screen and on paper are the server's, and while a slip has unsaved edits the screen shows
// no totals at all rather than a stale or client-made one.
import { parseStrictMoneyInput } from "@/lib/moneyInput";
import type { Payslip, PayslipLine, PayslipSettings, PayslipStatus, PayslipTemplateLine } from "@/lib/types";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function parsePeriod(period: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? { year: Number(m[1]), month } : null;
}

// The month a slip is for, as the hotel writes it on paper: first and last day, month name, year -
// "01-31 December 2026", "01-28 February 2027", "01-29 February 2028" (a leap year), "01-30 April 2026".
export function periodRangeText(period: string): string {
  const p = parsePeriod(period);
  if (!p) return period;
  // Day 0 of the next month is the last day of this one; UTC so no zone can move it.
  const lastDay = new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
  return `01-${String(lastDay).padStart(2, "0")} ${MONTH_NAMES[p.month - 1]} ${p.year}`;
}

// "December 2026" for a heading or a picker.
export function periodLabel(period: string): string {
  const p = parsePeriod(period);
  return p ? `${MONTH_NAMES[p.month - 1]} ${p.year}` : period;
}

function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

// A month moved by whole months; no Date, so no zone.
export function shiftPeriod(period: string, delta: number): string {
  const p = parsePeriod(period);
  if (!p) return period;
  const index = p.year * 12 + (p.month - 1) + delta;
  return periodKey(Math.floor(index / 12), (index % 12) + 1);
}

// The server refuses a month more than one ahead of the hotel's current one; the picker simply stops there.
export function latestPeriod(currentPeriod: string): string {
  return shiftPeriod(currentPeriod, 1);
}

export function isValidPeriod(value: string | null | undefined): value is string {
  return !!value && parsePeriod(value) !== null;
}

// An amount as the slip prints it: "-" for nothing, otherwise #,##0.00. The figure itself is the server's string.
export function formatSlipAmount(amount: string | null | undefined): string {
  if (!amount) return "-";
  const n = Number(amount);
  if (!Number.isFinite(n) || n === 0) return "-";
  const [whole, fraction = "00"] = amount.replace(/^-/, "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n < 0 ? "-" : ""}${grouped}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}

export type PayslipForm = {
  employeeName: string;
  department: string;
  position: string;
  joinDate: string;
  codeName: string;
  // By line id: what is typed in the amount field and in the note field.
  lines: Record<string, { amount: string; note: string }>;
};

// What the editor shows for a slip as the server holds it, a zero included: a line is never "empty" on the server
// (the amount is NOT NULL), so a fixed 0 from the employee's defaults and an untouched line are the same "0.00", and
// hiding it made the default look lost. The server still reads an emptied field as zero.
export function formFromPayslip(slip: Payslip): PayslipForm {
  return {
    employeeName: slip.employeeName,
    department: slip.department ?? "",
    position: slip.position ?? "",
    joinDate: slip.joinDate ?? "",
    codeName: slip.codeName ?? "",
    lines: Object.fromEntries(slip.lines.map((l) => [l.id, { amount: l.amount, note: l.note ?? "" }])),
  };
}

const norm = (value: string) => value.trim();

function sameAmount(a: string, b: string): boolean {
  const x = parseStrictMoneyInput(a).value;
  const y = parseStrictMoneyInput(b).value;
  if (x === y) return true;
  // "1000" and "1000.00" are the same typed figure; an empty field is zero. Compared as text of digits, not summed.
  const n = (v: string) => (v === "" ? 0 : Number(v));
  return Number.isFinite(n(x)) && Number.isFinite(n(y)) && n(x) === n(y);
}

// Has anything been typed since the last save (or the load)? While true the screen shows no totals.
export function hasUnsavedEdits(saved: PayslipForm, typed: PayslipForm): boolean {
  if (norm(saved.employeeName) !== norm(typed.employeeName)) return true;
  if (norm(saved.department) !== norm(typed.department)) return true;
  if (norm(saved.position) !== norm(typed.position)) return true;
  if (norm(saved.joinDate) !== norm(typed.joinDate)) return true;
  if (norm(saved.codeName) !== norm(typed.codeName)) return true;
  const ids = new Set([...Object.keys(saved.lines), ...Object.keys(typed.lines)]);
  for (const id of Array.from(ids)) {
    const a = saved.lines[id] ?? { amount: "", note: "" };
    const b = typed.lines[id] ?? { amount: "", note: "" };
    if (!sameAmount(a.amount, b.amount)) return true;
    if (norm(a.note) !== norm(b.note)) return true;
  }
  return false;
}

type TotalsView = { kind: "totals"; totalIncome: string; totalDeduction: string; netIncome: string } | { kind: "unsaved" };

// What the totals box shows: the server's figures from the last save, or - while there are edits the server has not
// seen - the sentence that says so. Never a figure made here.
export function totalsView(slip: Pick<Payslip, "totalIncome" | "totalDeduction" | "netIncome">, unsaved: boolean): TotalsView {
  return unsaved
    ? { kind: "unsaved" }
    : { kind: "totals", totalIncome: slip.totalIncome, totalDeduction: slip.totalDeduction, netIncome: slip.netIncome };
}

export const UNSAVED_TOTALS_TEXT = "Save to update the totals";

// The PATCH body: the whole editable content. A blank snapshot field is left out (the server clears it); amounts go
// as typed, normalised to a plain decimal - the server parses and refuses in words.
export function updateBody(slip: Payslip, form: PayslipForm) {
  const text = (v: string) => (v.trim() === "" ? undefined : v.trim());
  return {
    employeeName: form.employeeName.trim(),
    department: text(form.department),
    position: text(form.position),
    joinDate: text(form.joinDate),
    codeName: text(form.codeName),
    lines: slip.lines.map((line) => {
      const typed = form.lines[line.id] ?? { amount: "", note: "" };
      return { id: line.id, amount: parseStrictMoneyInput(typed.amount).value, note: line.allowsNote ? text(typed.note) : undefined };
    }),
  };
}

// A rejected request's field messages, by field: the 400 carries { error: { fieldErrors: { lines: ["..."] } } }.
export function payslipFieldErrors(body: unknown): Record<string, string> {
  const error = body && typeof body === "object" ? (body as { error?: unknown }).error : undefined;
  if (!error || typeof error !== "object") return {};
  const fields = (error as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {};
  const result: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fields)) {
    if (Array.isArray(messages) && messages.length > 0) result[field] = messages.join(" ");
  }
  return result;
}

export const STATUS_LABEL: Record<PayslipStatus, string> = { DRAFT: "Draft", ISSUED: "Issued", VOID: "Void" };

// Status chips use shape, not a new colour (the palette is full): a filled dot for issued, a hollow one for a draft,
// a struck-through label for void.
export const STATUS_MARK: Record<PayslipStatus, string> = { DRAFT: "○", ISSUED: "●", VOID: "✕" };

export function linesOfSide(slip: Pick<Payslip, "lines">, side: PayslipLine["side"]): PayslipLine[] {
  return slip.lines.filter((l) => l.side === side).sort((a, b) => a.position - b.position);
}

// The slips "Print all" sends to the printer: issued and draft ones, never void.
export function printableOfMonth<T extends { status: PayslipStatus }>(slips: T[]): T[] {
  return slips.filter((s) => s.status !== "VOID");
}

// "Issue all drafts": how many drafts the list on screen holds and which of them pay nothing, which usually means they
// were prepared and never filled in. Named in the confirmation; the server counts again and refuses a different number.
export function draftsToIssue<T extends { status: PayslipStatus; employeeName: string; netIncome: string }>(slips: T[]): { count: number; zeroNet: string[] } {
  const drafts = slips.filter((s) => s.status === "DRAFT");
  return { count: drafts.length, zeroNet: drafts.filter((s) => Number(s.netIncome) === 0).map((s) => s.employeeName) };
}

// ---- the template (ADMIN, Settings) ----------------------------------------------------------------------------


export type PayslipTemplateForm = Pick<PayslipSettings, "title" | "companyNameTh" | "addressTh" | "addressEn" | "incomeLines" | "deductionLines">;

export function templateFormFrom(settings: PayslipSettings): PayslipTemplateForm {
  return {
    title: settings.title,
    companyNameTh: settings.companyNameTh,
    addressTh: settings.addressTh,
    addressEn: settings.addressEn,
    incomeLines: settings.incomeLines.map((l) => ({ ...l })),
    deductionLines: settings.deductionLines.map((l) => ({ ...l })),
  };
}

const trimLines = (lines: PayslipTemplateLine[]) => lines.map((l) => ({ label: l.label.trim(), allowsNote: l.allowsNote }));

// What PUT /settings/payslip gets: texts and labels trimmed, nothing else changed.
export function templateInput(form: PayslipTemplateForm): PayslipTemplateForm {
  return {
    title: form.title.trim(),
    companyNameTh: form.companyNameTh.trim(),
    addressTh: form.addressTh.trim(),
    addressEn: form.addressEn.trim(),
    incomeLines: trimLines(form.incomeLines),
    deductionLines: trimLines(form.deductionLines),
  };
}

export function templateChanged(saved: PayslipTemplateForm, typed: PayslipTemplateForm): boolean {
  return JSON.stringify(templateInput(saved)) !== JSON.stringify(templateInput(typed));
}

// One line moved up (-1) or down (+1); at an end it stays where it is.
export function moveTemplateLine<T>(lines: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= lines.length || target < 0 || target >= lines.length) return lines;
  const next = lines.slice();
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// What the screen can check before the request; the server repeats it in its own words.
export function templateProblem(form: PayslipTemplateForm): string | null {
  const input = templateInput(form);
  if (!input.title || !input.companyNameTh || !input.addressTh || !input.addressEn) return "Every text is required.";
  for (const [name, lines] of [["Income", input.incomeLines], ["Deduction", input.deductionLines]] as const) {
    if (lines.length === 0) return `${name} needs at least one line.`;
    if (lines.length > 20) return `${name} can have at most 20 lines.`;
    if (lines.some((l) => l.label === "")) return `A ${name.toLowerCase()} line has no name.`;
    if (lines.some((l) => l.label.length > 60)) return `A ${name.toLowerCase()} line name is longer than 60 characters.`;
  }
  return null;
}
