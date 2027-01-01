import type { Role } from "@/lib/session";
import { staffName } from "@/lib/staffName";
import { ROLE_LABELS } from "@/lib/roles";

// How the History page shows an audit entry to a person. The server writes each entry's summary
// once, as plain text, and it embeds raw values - full record ids ("from order 41f8b768-4105-…")
// and enum values ("with ROOM_CHARGE payment", "from NEW to CONFIRMED"). Entries are immutable, so
// rewording the server's sentences would only fix new rows; this reads every row, old and new.

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// MULTI_WORD enum values are unambiguous. A single upper-case word is only an enum value when it
// is one of these - "VIP" in a guest tag or a shift code like "OP" must stay as written.
const MULTI_WORD_ENUM = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;
const SINGLE_WORD_ENUMS = new Set([
  "NEW",
  "CONFIRMED",
  "PAID",
  "CANCELLED",
  "OPEN",
  "SENT",
  "BOOKED",
  "COMPLETED",
  "DONE",
  "PENDING",
  "FAILED",
  "CASH",
  "CARD",
  "OTHER",
  "ADMIN",
  "MANAGER",
  "CASHIER",
  "WAITER",
  "STAFF",
  "DIRECT",
  "CLEAN",
  "DIRTY",
  "INSPECTED",
  "KITCHEN",
  "BAR",
  "SPA",
  "MORNING",
  "EVENING",
  "SPLIT",
  "ABSENCE",
]);
const SINGLE_WORD = /\b[A-Z]{2,}\b/g;

// Entries about attendance, pay, sick leave, payslips and shift requests are sent to an ADMIN only (the server leaves
// them out for a manager, AuditLogService#ADMIN_ONLY_ACTIONS). A filter that could only come back empty is not offered.
const STAFF_DATA_ACTION = /^(ATTENDANCE_|MEDICAL_CERTIFICATE_|PAYSLIP_|SHIFT_CHANGE_)|^(EMPLOYEE_PAY_RATE_CHANGED|EMPLOYEE_PATTERN_CHANGED|SHIFT_CODE_CERTIFICATE_CHANGED|ROSTER_MEDICAL_LEAVE_RECORDED|ROSTER_ACTUALS_EXPORTED|STAFF_AREA_COVERAGE_RULE_CHANGED|HR_VACATION_CHANGED|USER_ENROLLMENT_NUMBER_CHANGED|USER_OVERTIME_ELIGIBILITY_CHANGED)$/;
const STAFF_DATA_ENTITIES = new Set(["ATTENDANCE_PUNCH", "ATTENDANCE_DEVICE", "EMPLOYEE_PAY_RATE", "MEDICAL_CERTIFICATE", "STAFF_AREA_COVERAGE_RULE", "SHIFT_CHANGE_REQUEST", "PAYSLIP"]);

export function auditActionsFor<T extends string>(actions: readonly T[], role: Role): T[] {
  return actions.filter((a) => role === "ADMIN" || !STAFF_DATA_ACTION.test(a));
}

export function auditEntityTypesFor<T extends string>(types: readonly T[], role: Role): T[] {
  return types.filter((t) => role === "ADMIN" || !STAFF_DATA_ENTITIES.has(t));
}

// The sections of the Action filter, as in the menu; the first rule that fits decides.
const ACTION_GROUPS: [string, RegExp][] = [
  ["Bookings and guests", /^(BOOKINGS?_(?!TRACKER)|GUESTS?_|NIGHT_AUDIT_)/],
  ["Rooms and rates", /^(ROOMS?_(?!CHARGE)|RATE_|PROPERTY_MAP_|MAINTENANCE_)/],
  ["Restaurant and cash", /^(ORDER_|ROOM_CHARGE_|SHIFT_(OPENED|CLOSED|EXPORTED)|POS_|PRINT|MENU_|RESTAURANT_)/],
  ["Spa, gym and lighting", /^(SPA_|GYM_|LIGHTING_)/],
  ["Roster and attendance", /^(ROSTER_|SHIFT_|ATTENDANCE_|EMPLOYEE_|MEDICAL_|STAFF_AREA_|HR_|STAFF_EVE_|STAFF_THERAPIST_)/],
  ["Users and payslips", /^(USER_|PAYSLIP_)/],
];

export function auditActionGroups<T extends string>(actions: readonly T[]): { label: string; actions: T[] }[] {
  const groups = [...ACTION_GROUPS.map(([label]) => ({ label, actions: [] as T[] })), { label: "Settings and reports", actions: [] as T[] }];
  for (const action of actions) {
    const at = ACTION_GROUPS.findIndex(([, rule]) => rule.test(action));
    groups[at === -1 ? ACTION_GROUPS.length : at].actions.push(action);
  }
  for (const group of groups) group.actions.sort((a, b) => a.localeCompare(b, "en"));
  return groups.filter((g) => g.actions.length > 0);
}

// Same short reference the POS shows next to an order number (lib/posOrders.ts#orderRefLabel).
function shortRef(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function words(value: string): string {
  return value.replace(/_/g, " ").toLowerCase();
}

// "BOOKING_STATUS_CHANGED" -> "Booking status changed".
export function describeEnumValue(value: string): string {
  const lower = words(value);
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

// Booking statuses inside an audit sentence read as the labels staff see ("from NEW to CONFIRMED" -> "from Tentative to
// Confirmed"; "status CONFIRMED" at creation). Entries are immutable and keep the raw values - only the reading changes.
const STATUS_WORD: Record<string, string> = { NEW: "Tentative", CONFIRMED: "Confirmed", PAID: "Room paid", CANCELLED: "Cancelled" };
function statusWord(raw: string): string {
  return STATUS_WORD[raw.toUpperCase()] ?? raw;
}

function statusLabels(summary: string): string {
  return summary
    .replace(/(status changed from )(\w+)( to )(\w+)/gi, (_match, lead, oldStatus, mid, newStatus) => `${lead}${statusWord(oldStatus)}${mid}${statusWord(newStatus)}`)
    .replace(/(; status )(NEW|CONFIRMED)\b/g, (_match, lead, status) => `${lead}${statusWord(status)}`);
}

export function humanizeAuditSummary(summary: string): string {
  return statusLabels(summary)
    .replace(UUID, (id) => shortRef(id))
    .replace(MULTI_WORD_ENUM, (token) => words(token))
    .replace(SINGLE_WORD, (token) => (SINGLE_WORD_ENUMS.has(token) ? words(token) : token));
}

type AuditActor = { actorEmail: string; actorName?: string; actorRole: Role | null };

// Who did it: "Anna (Manager)", or "System" for a scheduled sweep (actorRole null - see the
// backend's AuditLogService#recordSystemAction), whose sentinel email means nothing to a reader.
export function describeAuditActor(entry: AuditActor): string {
  const { actorEmail, actorName, actorRole } = entry;
  return actorRole === null ? "System" : `${staffName(actorName, actorEmail)} (${ROLE_LABELS[actorRole] ?? describeEnumValue(actorRole)})`;
}

// "Order 41F8B768" for the record an entry is about.
export function describeAuditEntity(entityType: string, entityId: string): string {
  return `${describeEnumValue(entityType)} ${IS_UUID.test(entityId) ? shortRef(entityId) : entityId}`;
}

// One audit entry as a person reads it - the sentence and who did it. The booking page's History and the
// calendar panel's both render through this, so the page can no longer show "status CONFIRMED" / "from NEW to
// PAID" where the panel shows "Confirmed" / "from Tentative to Room paid".
export function describeAuditEntry(entry: AuditActor & { summary: string }): { text: string; actor: string } {
  return { text: humanizeAuditSummary(entry.summary), actor: describeAuditActor(entry) };
}
