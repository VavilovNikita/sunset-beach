// Shared client-side calls for the staff roster module (shift codes, patterns, the roster grid
// and its editing, coverage rules, attendance, pay rates, the actuals export) - mirrors
// lib/maintenanceTaskClient.ts's exact pattern (adminRequest + adminJsonInit for JSON bodies).
// All of this is MANAGER+ on the backend except listShiftCodes, which any
// authenticated staff member may call - see each function's own comment.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import { ADMIN_API_URL } from "@/lib/backend";
import { extractApiError } from "@/lib/apiError";
import type {
  RosterCopyInput,
  RosterCopyResult,
  AttendanceDayCorrectionInput,
  AttendanceDaySummary,
  AttendancePunch,
  EmployeePattern,
  EmployeePatternInput,
  EmployeePayRate,
  EmployeePayRateCreateInput,
  RosterEntry,
  RosterEntryCreateInput,
  RosterImportColorMappingInput,
  RosterImportColorMappingResult,
  RosterImportNameMappingInput,
  RosterImportNameMappingResult,
  RosterImportPreview,
  RosterImportResult,
  RosterGridImportCommitInput,
  RosterGridImportPreview,
  RosterGridImportResult,
  RosterMonth,
  RosterMoveInput,
  RosterReassignInput,
  RosterSwapInput,
  ShiftCode,
  ShiftCodeCreateInput,
  ShiftCodeDisplayColorUpdateInput,
  ShiftCodeKind,
  ShiftCodeVersionInput,
  StaffArea,
  StaffAreaCoverageRule,
  StaffAreaCoverageRuleInput,
  TerminalHealth,
  TodayShiftStatus,
  User,
} from "@/lib/types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

// Any authenticated staff member - an employee reading their own schedule needs to know what "9"
// or "PH" means as much as a manager building the grid does.
export async function listShiftCodes(staffArea?: StaffArea): Promise<Result<ShiftCode[]>> {
  const query = staffArea ? `?staffArea=${staffArea}` : "";
  const result = await adminRequest<ShiftCode[]>(`/shift-codes${query}`, undefined, "Could not load shift codes.");
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, data: result.data };
}

// Out of use ("Retire") or back into it ("Bring back"). Days that already have the code keep it.
export async function updateShiftCodeActive(id: string, active: boolean): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>(`/shift-codes/${id}/active`, adminJsonInit("PATCH", { active }), active ? "Could not bring this code back." : "Could not retire this code.");
}

export async function createShiftCode(input: ShiftCodeCreateInput): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>("/shift-codes", adminJsonInit("POST", input), "Could not save this shift code.");
}

// Edits an existing code: the backend saves a new version effective today (the edited row is
// retired, never changed), and moves roster entries from today on - plus employee patterns - to
// it. Earlier days keep the old version. Returns the new current version, whose id differs from
// `id` except for a second edit the same day (which amends today's version).
export async function createShiftCodeVersion(id: string, input: ShiftCodeVersionInput): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>(`/shift-codes/${id}/versions`, adminJsonInit("POST", input), "Could not save this shift code.");
}

// The one field on ShiftCode mutated in place on an existing row rather than only ever versioned
// by creating a new one - see ShiftCode.kind's own comment. Used to confirm (or correct)
// suggestedKind for a code that predates this field.
export async function updateShiftCodeKind(id: string, kind: ShiftCodeKind): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>(`/shift-codes/${id}/kind`, adminJsonInit("PATCH", { kind }), "Could not set this code's kind.");
}

// The second field mutated in place on an existing row rather than versioned - see
// ShiftCode.displayColor's own comment. Unlike kind, input.displayColor may be omitted/null to
// clear a code back to unset.
export async function updateShiftCodeDisplayColor(id: string, input: ShiftCodeDisplayColorUpdateInput): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>(`/shift-codes/${id}/display-color`, adminJsonInit("PATCH", input), "Could not set this code's colour.");
}

// Mutated in place like kind - see ShiftCode.requiresCertificate.
export async function updateShiftCodeRequiresCertificate(id: string, requiresCertificate: boolean): Promise<AdminResult<ShiftCode>> {
  return adminRequest<ShiftCode>(
    `/shift-codes/${id}/requires-certificate`,
    adminJsonInit("PATCH", { requiresCertificate }),
    "Could not save this setting."
  );
}

export async function setEmployeePattern(employeeUserId: string, input: EmployeePatternInput): Promise<AdminResult<EmployeePattern>> {
  return adminRequest<EmployeePattern>(
    `/employee-patterns/${employeeUserId}`,
    adminJsonInit("PUT", input),
    "Could not save this employee's pattern."
  );
}

export async function getRosterMonth(year: number, month: number): Promise<AdminResult<RosterMonth>> {
  return adminRequest<RosterMonth>(`/roster?year=${year}&month=${month}`, undefined, "Could not load the roster.");
}

export async function generateRosterMonth(year: number, month: number): Promise<AdminResult<RosterMonth>> {
  return adminRequest<RosterMonth>(`/roster/generate?year=${year}&month=${month}`, adminJsonInit("POST"), "Could not generate this month.");
}

// MANAGER+. Fills the month by weekday from an earlier stretch of roster - see POST /roster/copy.
export async function copyRosterMonth(input: RosterCopyInput): Promise<AdminResult<RosterCopyResult>> {
  return adminRequest<RosterCopyResult>("/roster/copy", adminJsonInit("POST", input), "Could not copy the roster.");
}

export async function createRosterEntry(input: RosterEntryCreateInput): Promise<AdminResult<RosterEntry>> {
  return adminRequest<RosterEntry>("/roster/entries", adminJsonInit("POST", input), "Could not assign this shift.");
}

export async function deleteRosterEntry(id: string): Promise<AdminResult<true>> {
  const result = await adminRequest<{ ok: boolean }>(`/roster/entries/${id}`, { method: "DELETE" }, "Could not remove this shift.");
  if (!result.ok) return result;
  return { ok: true, data: true, status: result.status };
}

export async function moveRosterEntry(id: string, input: RosterMoveInput): Promise<AdminResult<RosterEntry>> {
  return adminRequest<RosterEntry>(`/roster/entries/${id}/date`, adminJsonInit("PATCH", input), "Could not move this shift.");
}

export async function reassignRosterEntry(id: string, input: RosterReassignInput): Promise<AdminResult<RosterEntry>> {
  return adminRequest<RosterEntry>(`/roster/entries/${id}/employee`, adminJsonInit("PATCH", input), "Could not reassign this shift.");
}

export async function swapRosterEntries(id: string, input: RosterSwapInput): Promise<AdminResult<RosterEntry>> {
  return adminRequest<RosterEntry>(`/roster/entries/${id}/swap`, adminJsonInit("POST", input), "Could not swap these shifts.");
}

export async function setRosterEntryLocked(id: string, locked: boolean): Promise<AdminResult<RosterEntry>> {
  return adminRequest<RosterEntry>(`/roster/entries/${id}/lock`, adminJsonInit("PATCH", { locked }), "Could not change the lock.");
}

// PATCH /users/{id}/staff-area - ADMIN only, unlike the rest of this file (staffArea lives under
// /users/**, which is deliberately outside the ordinary role hierarchy - see the backend
// CLAUDE.md's Authorization section). Called once per employee for the roster grid's own bulk
// "no area set" fix - there is no separate batch endpoint.
export async function updateUserStaffArea(userId: string, staffArea: StaffArea | null): Promise<AdminResult<User>> {
  return adminRequest<User>(`/users/${userId}/staff-area`, adminJsonInit("PATCH", { staffArea }), "Could not set this employee's area.");
}

export async function setStaffAreaCoverageRule(staffArea: StaffArea, input: StaffAreaCoverageRuleInput): Promise<AdminResult<StaffAreaCoverageRule>> {
  return adminRequest<StaffAreaCoverageRule>(
    `/staff-area-coverage-rules/${staffArea}`,
    adminJsonInit("PUT", input),
    "Could not save this coverage rule."
  );
}

// includeVoided: also the punches a correction replaced (each with who/when/why) - the day's history.
export async function listAttendancePunches(
  employeeUserId: string,
  from: string,
  to: string,
  includeVoided = false
): Promise<AdminResult<AttendancePunch[]>> {
  return adminRequest<AttendancePunch[]>(
    `/attendance?employeeUserId=${employeeUserId}&from=${from}&to=${to}${includeVoided ? "&includeVoided=true" : ""}`,
    undefined,
    "Could not load attendance."
  );
}

// Replaces one day's punches; the old ones are voided and kept as history (see
// AttendanceDayCorrectionInput). Returns the day's live punches afterwards.
export async function correctAttendanceDay(input: AttendanceDayCorrectionInput): Promise<AdminResult<AttendancePunch[]>> {
  return adminRequest<AttendancePunch[]>("/attendance/day", adminJsonInit("PUT", input), "Could not save this correction.");
}

export async function getAttendanceSummary(employeeUserId: string, year: number, month: number): Promise<AdminResult<AttendanceDaySummary[]>> {
  return adminRequest<AttendanceDaySummary[]>(
    `/attendance/summary?employeeUserId=${employeeUserId}&year=${year}&month=${month}`,
    undefined,
    "Could not load the attendance summary."
  );
}

// "Who's on shift right now" - meant to be polled (see the Today tab), not fetched once. See
// TodayShiftStatus's own comment for who appears here and what referenceTime means per state.
export async function getTodayShiftBoard(): Promise<AdminResult<TodayShiftStatus[]>> {
  return adminRequest<TodayShiftStatus[]>("/attendance/today", undefined, "Could not load today's shift board.");
}

export async function getTerminalHealth(): Promise<AdminResult<TerminalHealth>> {
  return adminRequest<TerminalHealth>("/attendance/terminal-health", undefined, "Could not check the fingerprint terminals.");
}

export async function listEmployeePayRates(employeeUserId: string): Promise<AdminResult<EmployeePayRate[]>> {
  return adminRequest<EmployeePayRate[]>(`/employee-pay-rates?employeeUserId=${employeeUserId}`, undefined, "Could not load pay rate history.");
}

export async function createEmployeePayRate(input: EmployeePayRateCreateInput): Promise<AdminResult<EmployeePayRate>> {
  return adminRequest<EmployeePayRate>("/employee-pay-rates", adminJsonInit("POST", input), "Could not save this rate.");
}

// Not JSON (the backend returns the .xlsx workbook's own binary content type), so this bypasses
// adminRequest and reads the body as a Blob directly - same bypass-adminRequest shape as
// exportRosterGridXlsx below, same ADMIN_API_URL origin, same credentials:"include", same
// extractApiError handling on failure (the admin-proxy route still returns a JSON ErrorMessage
// body on a non-2xx status, since that path is only hit on a genuine error, never on the
// workbook's own success response). Was exportRosterActualsCsv/text/csv before this export
// switched from planned roster hours to real attendance with a per-punch detail sheet, which
// needed two sheets a CSV can't express.
export async function exportRosterActualsXlsx(year: number, month: number): Promise<Result<Blob>> {
  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_URL}/roster/actuals-export?year=${year}&month=${month}`, { credentials: "include" });
  } catch {
    return { ok: false, error: "No connection — check the network and try again." };
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    return { ok: false, error: extractApiError(data, "Could not export this month.") };
  }
  return { ok: true, data: await res.blob() };
}

// ADMIN only (stricter than the actuals export above - same floor as the Excel import). Not JSON,
// so this reads the body as a Blob directly - same bypass-adminRequest shape as
// exportRosterActualsXlsx above, for the same reason.
export async function exportRosterGridXlsx(year: number, month: number): Promise<Result<Blob>> {
  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_URL}/roster/export?year=${year}&month=${month}`, { credentials: "include" });
  } catch {
    return { ok: false, error: "No connection — check the network and try again." };
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    return { ok: false, error: extractApiError(data, "Could not export this month.") };
  }
  return { ok: true, data: await res.blob() };
}

// --- Excel schedule import (ADMIN only) ------------------------------------------------------
// See the backend's RosterImportService doc: preview is a dry run (writes nothing, not even a
// mapping), name-mappings/color-mappings each resolve one unresolved item and are remembered from
// then on, commit re-derives everything fresh from the staged file and writes it.

export async function previewRosterImport(
  file: File, year: number, month: number, replaceMonth = false
): Promise<Result<RosterImportPreview>> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("year", String(year));
  formData.append("month", String(month));
  // The server keeps the mode with the staged file; commit uses the one the preview was made with.
  if (replaceMonth) formData.append("replaceMonth", "true");
  const result = await adminRequest<RosterImportPreview>(
    "/roster/import/preview", { method: "POST", body: formData }, "Could not read this file."
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, data: result.data };
}

export async function createRosterImportNameMapping(input: RosterImportNameMappingInput): Promise<AdminResult<RosterImportNameMappingResult>> {
  return adminRequest<RosterImportNameMappingResult>(
    "/roster/import/name-mappings", adminJsonInit("POST", input), "Could not save this mapping."
  );
}

export async function createRosterImportColorMapping(input: RosterImportColorMappingInput): Promise<AdminResult<RosterImportColorMappingResult>> {
  return adminRequest<RosterImportColorMappingResult>(
    "/roster/import/color-mappings", adminJsonInit("POST", input), "Could not save this mapping."
  );
}

export async function commitRosterImport(importId: string): Promise<AdminResult<RosterImportResult>> {
  return adminRequest<RosterImportResult>(
    "/roster/import/commit", adminJsonInit("POST", { importId }), "Could not import this month."
  );
}

// --- Roster grid re-import (ADMIN only) - re-imports THIS app's own GET /roster/export output.
// See RosterGridImportPreview's own comment in lib/types.ts for how it differs from the importer
// above.

export async function previewRosterGridImport(file: File, year: number, month: number): Promise<Result<RosterGridImportPreview>> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("year", String(year));
  formData.append("month", String(month));
  const result = await adminRequest<RosterGridImportPreview>(
    "/roster/grid-import/preview", { method: "POST", body: formData }, "Could not read this file."
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, data: result.data };
}

export async function commitRosterGridImport(input: RosterGridImportCommitInput): Promise<AdminResult<RosterGridImportResult>> {
  return adminRequest<RosterGridImportResult>(
    "/roster/grid-import/commit", adminJsonInit("POST", input), "Could not import this month."
  );
}

// What generating a month left out, if anything: an old pattern whose default code is sick leave.
export function sickDaysNotGenerated(month: RosterMonth): string | null {
  const n = month.skippedSickLeave ?? 0;
  if (n === 0) return null;
  return `${n} sick day${n === 1 ? "" : "s"} not generated: a pattern has a sick-leave code as its default. Change it on the Patterns tab (an administrator).`;
}

// The copy ran but wrote nothing: say why, in words, instead of leaving the grid as it was.
export function nothingToCopy(r: RosterCopyResult): string {
  if (r.skippedExisting > 0) return "Nothing to copy: every day that source period would fill is already filled.";
  if (r.skippedNoCurrentCode > 0) return "Nothing to copy: the shift codes used in that period are not in force on the new dates.";
  if (r.skippedSickLeave > 0) return "Nothing to copy: the source period has only sick days, which are never copied.";
  return "Nothing to copy: the source period has no shifts.";
}
