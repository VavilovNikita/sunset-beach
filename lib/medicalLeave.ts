// Sick leave and medical certificates: the pure rules behind the roster's MC actions, the "Record sick leave"
// dialog and the Medical certificates tab. The server decides everything again (backend CLAUDE.md, "Medical
// certificates"); this only offers what can work and says beforehand what will happen.
import { addDaysToDateKey } from "@/lib/hotelDate";
import { resolveShiftCodesForArea } from "@/lib/rosterGrid";
import type { RosterEntry, ShiftCode, StaffArea } from "@/lib/types";

// The server's own limits (MedicalCertificateService, MedicalCertificateStorage).
export const MAX_PERIOD_DAYS = 90;
export const MAX_NOTE_LENGTH = 300;
export const MAX_FILES_PER_UPLOAD = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const CERTIFICATE_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

// What an MC day is: its code is one a certificate is expected for.
export function isSickDay(entry: Pick<RosterEntry, "shiftCode">): boolean {
  return entry.shiftCode.requiresCertificate === true;
}

export type SickCellActions = {
  markSick: boolean;
  removeSick: boolean;
  attachCertificate: boolean;
  viewCertificate: boolean;
};

// What this reader may do about sick leave on one cell. `canRecord`: MANAGER+ or the HR director.
// `mayHandleFiles`: the HR director or an administrator (a manager sees that a certificate exists, and may
// open its panel, but adds nothing to it). A deactivated employee gets no new shift; what they already have
// can still be removed, and their certificate still filed.
export function sickCellActions({
  canRecord,
  mayHandleFiles,
  employeeActive,
  entry,
}: {
  canRecord: boolean;
  mayHandleFiles: boolean;
  employeeActive: boolean;
  entry: Pick<RosterEntry, "shiftCode" | "locked" | "certificateId"> | null;
}): SickCellActions {
  const sick = entry !== null && isSickDay(entry);
  const covered = sick && Boolean(entry?.certificateId);
  return {
    markSick: canRecord && employeeActive && !sick,
    // A lock holds against a removal for everyone: unlocking is a manager's gesture.
    removeSick: canRecord && sick && !entry!.locked,
    attachCertificate: mayHandleFiles && sick && !covered,
    viewCertificate: covered,
  };
}

// The codes the dialog offers for one employee: current ones that need a certificate, resolved for their
// department the way the grid's own picker resolves codes (an area's code beats a shared one of the same name).
export function certificateCodes(codes: ShiftCode[], area: StaffArea | null): ShiftCode[] {
  const active = codes.filter((c) => c.active);
  const resolved = area ? resolveShiftCodesForArea(active, area) : active;
  return resolved.filter((c) => c.requiresCertificate);
}

// The period the dialog opens with: the clicked day, and when that day is already sick leave, the sick days
// of the same employee that touch it on either side - one illness, one certificate. Only the days on screen are
// known, so it never reaches past them.
export function sickLeaveRange(
  entries: Pick<RosterEntry, "employeeUserId" | "date" | "shiftCode">[],
  employeeUserId: string,
  date: string
): { from: string; to: string } {
  const sick = new Set(entries.filter((e) => e.employeeUserId === employeeUserId && isSickDay(e)).map((e) => e.date));
  if (!sick.has(date)) return { from: date, to: date };
  let from = date;
  let to = date;
  while (sick.has(addDaysToDateKey(from, -1))) from = addDaysToDateKey(from, -1);
  while (sick.has(addDaysToDateKey(to, 1))) to = addDaysToDateKey(to, 1);
  return { from, to };
}

// Every date of a period, or none when it is not a period the server would take (so a half-typed date never
// builds a list of thousands).
export function datesOfPeriod(from: string, to: string): string[] {
  if (periodProblem(from, to)) return [];
  const dates: string[] = [];
  for (let d = from; d <= to; d = addDaysToDateKey(d, 1)) dates.push(d);
  return dates;
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function periodProblem(from: string, to: string): { field: "fromDate" | "toDate"; message: string } | null {
  if (!DATE_KEY.test(from)) return { field: "fromDate", message: "Choose the first day." };
  if (!DATE_KEY.test(to)) return { field: "toDate", message: "Choose the last day." };
  if (to < from) return { field: "toDate", message: "The last day can't be before the first day." };
  if (to > addDaysToDateKey(from, MAX_PERIOD_DAYS - 1)) {
    return { field: "toDate", message: `A period can be at most ${MAX_PERIOD_DAYS} days.` };
  }
  return null;
}

// The months a period touches, to read the roster for the preview.
export function monthsOfPeriod(from: string, to: string): { year: number; month: number }[] {
  const months: { year: number; month: number }[] = [];
  for (const d of datesOfPeriod(from, to)) {
    const year = Number(d.slice(0, 4));
    const month = Number(d.slice(5, 7));
    const last = months[months.length - 1];
    if (!last || last.year !== year || last.month !== month) months.push({ year, month });
  }
  return months;
}

export type SickLeaveDay =
  | { date: string; change: "new" }
  | { date: string; change: "replace"; code: string; locked: boolean }
  | { date: string; change: "same" };

// What recording sick leave would do to each day - the server's rule: a free day gets the code, another entry
// is replaced (a locked one too), a day that already carries the code (any version of it that needs a
// certificate) is left as it is.
export function sickLeavePreview(
  entries: Pick<RosterEntry, "employeeUserId" | "date" | "shiftCode" | "locked">[],
  employeeUserId: string,
  from: string,
  to: string,
  code: Pick<ShiftCode, "id" | "code">
): SickLeaveDay[] {
  const byDate = new Map(entries.filter((e) => e.employeeUserId === employeeUserId).map((e) => [e.date, e]));
  return datesOfPeriod(from, to).map((date): SickLeaveDay => {
    const entry = byDate.get(date);
    if (!entry) return { date, change: "new" };
    const same = entry.shiftCode.id === code.id || (isSickDay(entry) && entry.shiftCode.code === code.code);
    return same ? { date, change: "same" } : { date, change: "replace", code: entry.shiftCode.code, locked: entry.locked };
  });
}

export type ChosenFile = { name: string; size: number; type: string };

// A check before the upload, so a 40 MB photo is refused without being sent. The server reads the bytes and
// decides; this only knows the name and what the browser says the type is.
export function filesProblem(files: ChosenFile[]): string | null {
  if (files.length > MAX_FILES_PER_UPLOAD) return `At most ${MAX_FILES_PER_UPLOAD} files can be uploaded at once.`;
  for (const f of files) {
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name) && !["application/pdf", "image/jpeg", "image/png"].includes(f.type)) {
      return `${f.name} is not a PDF, JPG or PNG.`;
    }
    if (f.size > MAX_FILE_BYTES) return `${f.name} is larger than 10 MB.`;
    if (f.size === 0) return `${f.name} is empty.`;
  }
  return null;
}

export function noteProblem(note: string): string | null {
  return [...note.trim()].length > MAX_NOTE_LENGTH ? `A note can be at most ${MAX_NOTE_LENGTH} characters.` : null;
}

export type MedicalFormField = "employeeUserId" | "fromDate" | "toDate" | "shiftCodeId" | "note" | "files";

const FIELDS: MedicalFormField[] = ["employeeUserId", "fromDate", "toDate", "shiftCodeId", "note", "files"];

export type MedicalFormError = { field: MedicalFormField | null; message: string };

// A refusal, put beside the field the server names ({ error: { fieldErrors: { files: [...] } } }); anything
// else (a 403, a 409, a lost connection) is about the save as a whole.
export function medicalFormError(error: string, body: unknown): MedicalFormError {
  const inner = body && typeof body === "object" && "error" in body ? (body as { error: unknown }).error : null;
  const fields = inner && typeof inner === "object" ? ((inner as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {}) : {};
  for (const field of FIELDS) {
    const message = fields[field]?.[0];
    if (message) return { field, message };
  }
  return { field: null, message: error };
}

export type UncoveredEmployee = { employeeUserId: string; employeeName: string; days: { date: string; code: string }[] };

// The month's sick days with no certificate, per employee - read off the roster already loaded.
export function uncoveredSickDays(
  entries: Pick<RosterEntry, "employeeUserId" | "employeeName" | "date" | "shiftCode" | "certificateId">[]
): UncoveredEmployee[] {
  const byEmployee = new Map<string, UncoveredEmployee>();
  for (const e of entries) {
    if (!isSickDay(e) || e.certificateId) continue;
    const row = byEmployee.get(e.employeeUserId) ?? { employeeUserId: e.employeeUserId, employeeName: e.employeeName, days: [] };
    row.days.push({ date: e.date, code: e.shiftCode.code });
    byEmployee.set(e.employeeUserId, row);
  }
  return [...byEmployee.values()]
    .map((row) => ({ ...row, days: [...row.days].sort((a, b) => a.date.localeCompare(b.date)) }))
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, "en", { sensitivity: "base" }));
}

export function fileCountLabel(count: number): string {
  return `${count} ${count === 1 ? "file" : "files"}`;
}

export function fileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
