import type { JobFunction, Role } from "@/lib/session";

// Attendance (who is on shift, lateness), everything derived from it, pay rates and sick leave are for the
// administrators and the HR director only (the HR job function, whatever the role). A MANAGER without HR works
// with shifts: the grid and the shift codes. The backend enforces the same (SecurityConfig), so showing a tab
// or a button whose request is a 403 would be a working-looking page that fails; the page itself checks too,
// because a hidden link is not access control.

type Functions = readonly JobFunction[];

// May see the staff's attendance, pay and health data: ADMIN or the HR director.
export function seesStaffData(role: Role, functions: Functions): boolean {
  return role === "ADMIN" || functions.includes("HR");
}

export function canEditRoster(role: Role): boolean {
  return role === "MANAGER" || role === "ADMIN";
}

export function canOpenRoster(role: Role, functions: Functions): boolean {
  return canEditRoster(role) || functions.includes("HR");
}

export const ROSTER_TABS = [
  { key: "grid", label: "Grid", visible: canOpenRoster },
  { key: "codes", label: "Shift codes", visible: (role: Role) => canEditRoster(role) },
  { key: "patterns", label: "Patterns", visible: seesStaffData },
  { key: "coverage", label: "Coverage", visible: seesStaffData },
  { key: "today", label: "Today", visible: seesStaffData },
  { key: "attendance", label: "Attendance", visible: seesStaffData },
  { key: "certificates", label: "Medical certificates", visible: seesStaffData },
  { key: "payrates", label: "Pay rates", visible: seesStaffData },
] as const;

export type RosterTabKey = (typeof ROSTER_TABS)[number]["key"];

// Patterns, coverage rules, pay rates and a day's punches are written by an administrator only; the HR
// director reads them.
export function canChangeStaffSetup(role: Role): boolean {
  return role === "ADMIN";
}

// Record sick leave, move or remove such a day.
export function canRecordSickLeave(role: Role, functions: Functions): boolean {
  return seesStaffData(role, functions);
}

// Whether a shift code needs a medical certificate is a setting of the codes, not work with sick leave:
// administrators only.
export function canChangeCertificateFlag(role: Role): boolean {
  return role === "ADMIN";
}

// Add, change and open a certificate's files - health data.
export function canHandleCertificates(role: Role, functions: Functions): boolean {
  return seesStaffData(role, functions);
}

// Certificates are kept; only an administrator removes one.
export function canDeleteCertificates(role: Role): boolean {
  return role === "ADMIN";
}

export function visibleRosterTabs(role: Role, functions: Functions): readonly (typeof ROSTER_TABS)[number][] {
  return ROSTER_TABS.filter((t) => t.visible(role, functions));
}

// An unknown or not-offered tab falls back to the grid, which every reader has.
export function parseRosterTab(raw: string | undefined, role: Role, functions: Functions): RosterTabKey {
  return visibleRosterTabs(role, functions).find((t) => t.key === raw)?.key ?? "grid";
}
