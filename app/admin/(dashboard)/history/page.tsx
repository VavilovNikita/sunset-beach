import AuditEntityFilter from "@/components/admin/AuditEntityFilter";
import Link from "next/link";
import { BackendError } from "@/lib/backend";
import { backendJson } from "@/lib/backendServer";
import { extractApiError } from "@/lib/apiError";
import { requireRoleAtLeast, requireSessionUser } from "@/lib/rbac";
import { AUDIT_ENTITY_TYPES, type AuditAction, type AuditLogPage } from "@/lib/types";
import { formatTimestamp } from "@/lib/formatDate";
import { auditActionsFor, auditEntityTypesFor, describeAuditActor, describeAuditEntity, describeEnumValue, humanizeAuditSummary } from "@/lib/auditDisplay";

export const metadata = { title: "History" };

const ACTIONS: AuditAction[] = [
  "BOOKING_CREATED",
  "BOOKING_STATUS_CHANGED",
  "BOOKING_PAYMENT_NOTE_CHANGED",
  "BOOKING_SCHEDULE_CHANGED",
  "BOOKING_ROOM_ASSIGNED",
  "BOOKING_NO_SHOW_UNDONE",
  "BOOKINGS_EXPORTED",
  "GUESTS_MERGED",
  "ROOM_PRICE_CHANGED",
  "ROOM_DELETED",
  "ROOM_FIRST_PHOTO_CHANGED",
  "POS_TABLE_CREATED",
  "POS_TABLE_UPDATED",
  "POS_TABLE_DELETED",
  "PRINTER_CREATED",
  "PRINTER_UPDATED",
  "PRINTER_DELETED",
  "RATE_OVERRIDE_CHANGED",
  "ORDER_CLOSED",
  "ORDER_CANCELLED",
  "ROOM_CHARGE_POSTED",
  "BOOKING_FOLIO_PAYMENT_RECORDED",
  "BOOKING_FOLIO_PAYMENT_CANCELLED",
  "BOOKING_FOLIO_REFUNDED",
  "SHIFT_OPENED",
  "SHIFT_CLOSED",
  "SHIFT_EXPORTED",
  "USER_CREATED",
  "USER_ROLE_CHANGED",
  "USER_ACTIVE_CHANGED",
  "USER_PASSWORD_RESET",
  "USER_EMAIL_CHANGED",
  "USER_SIGNED_OUT_EVERYWHERE",
  "ROOM_UNIT_CREATED",
  "ROOM_UNIT_UPDATED",
  "ROOM_UNIT_DELETED",
  "ROOM_UNIT_BLOCK_CREATED",
  "ROOM_UNIT_BLOCK_DELETED",
  "ATTENDANCE_DEVICE_CREATED",
  "ATTENDANCE_DEVICE_UPDATED",
  "ATTENDANCE_DEVICE_DELETED",
  "MENU_ITEM_CREATED",
  "MENU_ITEM_UPDATED",
  "MENU_ITEM_DELETED",
  "NIGHT_AUDIT_CLOSED",
  "SHIFT_CODE_CERTIFICATE_CHANGED",
  "SHIFT_CODE_RETIRED",
  "SHIFT_CODE_RESTORED",
  "ROSTER_MEDICAL_LEAVE_RECORDED",
  "MEDICAL_CERTIFICATE_CREATED",
  "MEDICAL_CERTIFICATE_FILES_ADDED",
  "MEDICAL_CERTIFICATE_UPDATED",
  "MEDICAL_CERTIFICATE_DELETED",
  "MEDICAL_CERTIFICATE_FILE_DELETED",
  "MEDICAL_CERTIFICATE_FILE_DOWNLOADED",
];

const ENTITY_TYPES = AUDIT_ENTITY_TYPES;

const PAGE_SIZE = 50;

// "BOOKING_STATUS_CHANGED" -> "Booking status changed", "ROOM_UNIT" -> "Room unit" - readable
// without a hand-maintained label table that would drift from the actual enum values over time.
function describeAction(action: AuditAction): string {
  return describeEnumValue(action);
}

export default async function AdminHistoryPage(
  props: {
    searchParams: Promise<{ actorEmail?: string; action?: string; entityType?: string; entityId?: string; from?: string; to?: string; page?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  await requireRoleAtLeast("MANAGER");

  const { actorEmail, action, entityType, entityId, from, to } = searchParams;
  const page = Math.max(0, Number(searchParams.page) || 0);
  const { role } = await requireSessionUser();

  const query = new URLSearchParams();
  if (actorEmail) query.set("actorEmail", actorEmail);
  if (action) query.set("action", action);
  if (entityType) query.set("entityType", entityType);
  if (entityId) query.set("entityId", entityId);
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  query.set("page", String(page));
  query.set("pageSize", String(PAGE_SIZE));

  // A filter the backend rejects (an Entity ID with no Entity type, a "from" after "to") comes back
  // as a 400 - shown next to the form instead of thrown, which used to take the whole page down
  // as a 500 and left no way to see what was wrong with the filter.
  let result: AuditLogPage = { items: [], page, pageSize: PAGE_SIZE, totalCount: 0 };
  let filterError: string | null = null;
  try {
    result = await backendJson<AuditLogPage>(`/audit-log?${query.toString()}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 400) {
      filterError = extractApiError(e.body, e.message);
    } else {
      throw e;
    }
  }

  const filterQuery = new URLSearchParams(query);
  filterQuery.delete("page");
  const pageLink = (targetPage: number) => {
    const q = new URLSearchParams(filterQuery);
    q.set("page", String(targetPage));
    return `/admin/history?${q.toString()}`;
  };
  const hasNextPage = (page + 1) * PAGE_SIZE < result.totalCount;

  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow text-sea mb-2">Audit trail</p>
        <h1 className="font-display italic text-3xl">History</h1>
        <p className="text-sm text-cream/50 mt-2">
          Read-only record of significant staff actions — money and guest data. {result.totalCount} matching entr
          {result.totalCount === 1 ? "y" : "ies"}.
        </p>
        {role !== "ADMIN" && (
          <p className="text-sm text-cream/50 mt-1">Attendance, pay, sick leave, payslip and shift request entries are shown to administrators only.</p>
        )}
      </div>

      <form
        method="get"
        className="flex flex-wrap items-end gap-4 mb-8 bg-ink2/40 border border-cream/10 rounded-xl p-4"
      >
        <div>
          <label htmlFor="history-staff-email" className="eyebrow text-cream/60 block mb-1">Staff name or email</label>
          <input
            id="history-staff-email"
            type="text"
            name="actorEmail"
            defaultValue={actorEmail}
            placeholder="contains…"
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="history-action" className="eyebrow text-cream/60 block mb-1">Action</label>
          <select
            id="history-action"
            name="action"
            defaultValue={action ?? ""}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All</option>
            {auditActionsFor(ACTIONS, role).map((a) => (
              <option key={a} value={a}>
                {describeAction(a)}
              </option>
            ))}
          </select>
        </div>
        <AuditEntityFilter
          types={auditEntityTypesFor(ENTITY_TYPES, role).map((t) => ({ value: t, label: describeEnumValue(t) }))}
          initialType={entityType ?? ""}
          initialId={entityId ?? ""}
        />
        <div>
          <label htmlFor="history-from" className="eyebrow text-cream/60 block mb-1">From</label>
          <input
            id="history-from"
            type="date"
            name="from"
            defaultValue={from}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="history-to" className="eyebrow text-cream/60 block mb-1">To</label>
          <input
            id="history-to"
            type="date"
            name="to"
            defaultValue={to}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium"
        >
          Filter
        </button>
      </form>

      {filterError && (
        <p className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3 mb-8">{filterError}</p>
      )}

      <div className="space-y-2">
        {!filterError && result.items.length === 0 && <p className="text-sm text-cream/40">No matching entries.</p>}
        {result.items.map((entry) => (
          <div key={entry.id} className="bg-ink2/40 border border-cream/10 rounded-xl p-4 text-sm">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <span className="text-cream font-medium">{describeAction(entry.action)}</span>
              <span className="text-xs text-cream/40">{formatTimestamp(entry.createdAt)}</span>
            </div>
            <p className="text-cream/70 mt-1">{humanizeAuditSummary(entry.summary)}</p>
            <p className="text-xs text-cream/40 mt-2">
              <span title={entry.actorRole === null ? undefined : entry.actorEmail}>{describeAuditActor(entry)}</span>
              {entry.entityId && (
                <>
                  {" · "}
                  <span title={entry.entityId}>{describeAuditEntity(entry.entityType, entry.entityId)}</span>
                </>
              )}
            </p>
          </div>
        ))}
      </div>

      {(page > 0 || hasNextPage) && (
        <div className="flex items-center justify-center gap-3 mt-8">
          <Link
            href={pageLink(Math.max(0, page - 1))}
            aria-disabled={page === 0}
            className={`rounded-full border border-cream/25 px-4 py-2 text-sm ${
              page === 0 ? "opacity-40 pointer-events-none" : "hover:border-cream/50 transition-colors"
            }`}
          >
            ← Prev
          </Link>
          <p className="text-cream/50 text-sm">Page {page + 1}</p>
          <Link
            href={pageLink(page + 1)}
            aria-disabled={!hasNextPage}
            className={`rounded-full border border-cream/25 px-4 py-2 text-sm ${
              !hasNextPage ? "opacity-40 pointer-events-none" : "hover:border-cream/50 transition-colors"
            }`}
          >
            Next →
          </Link>
        </div>
      )}
    </div>
  );
}
