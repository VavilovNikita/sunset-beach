import Link from "next/link";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { requireRoleAtLeast } from "@/lib/rbac";
import LoadProblem from "@/components/LoadProblem";
import { STATUS_LABELS, STATUS_STYLES, PAYMENT_METHOD_LABELS, orderNumberLabel, ticketHeading } from "@/lib/posOrders";
import type { Order, Shift, Table } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";

export const metadata = { title: "Orders" };

// Mobile deliberately doesn't offer the admin's full period/status/table/staff filter form (see
// /admin/pos/orders) - a cashier in the zал reaches for this to look something up from *their own*
// shift, not to run a manager-style review across staff and weeks. shiftId in the URL (from
// PosShiftPanel's "Orders in this shift" link) covers a past shift too, not just the current one.
export default async function PosOrderHistoryPage(props: { searchParams: Promise<{ shiftId?: string }> }) {
  const searchParams = await props.searchParams;
  await requireRoleAtLeast("CASHIER");

  let shiftId = searchParams.shiftId ?? null;
  if (!shiftId) {
    try {
      shiftId = (await backendJson<Shift>("/shifts/current", { auth: true })).id;
    } catch (e) {
      // 404 is "no open shift"; anything else is not knowing - never told as "no shift".
      if (!(e instanceof BackendError && e.status === 404)) {
        return (
          <div className="p-4">
            <h1 className="font-display italic text-2xl mb-4">Orders</h1>
            <LoadProblem what={["your shift"]} hint="Reload the page to see its orders." />
          </div>
        );
      }
    }
  }

  if (!shiftId) {
    return (
      <div className="p-4">
        <h1 className="font-display italic text-2xl mb-4">Orders</h1>
        <p className="text-sm text-cream/60">
          No open shift right now, and none was specified.{" "}
          <Link href="/pos/shifts" className="inline-flex items-center min-h-11 text-sea underline underline-offset-4">
            Open a shift →
          </Link>
        </p>
      </div>
    );
  }

  const [orders, tables] = await Promise.all([
    backendJson<Order[]>(`/orders?shiftId=${shiftId}`, { auth: true }),
    backendJsonOrDefault<Table[] | null>("/tables", null, { auth: true }),
  ]);
  const tablesById = new Map((tables ?? []).map((t) => [t.id, t]));

  return (
    <div className="p-4">
      <h1 className="font-display italic text-2xl mb-4">Orders in this shift</h1>

      {orders.length === 0 ? (
        <p className="text-sm text-cream/50">No orders were paid during this shift.</p>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <Link
              key={o.id}
              href={`/pos/orders/${o.id}`}
              className="flex items-center justify-between gap-3 bg-ink2 border border-cream/10 rounded-2xl p-4 active:bg-cream/5 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-cream truncate">
                  {o.tableId ? (tablesById.get(o.tableId)?.label ?? (tables ? "Deleted table" : "Table")) : ticketHeading(o)}{" "}
                  <span className="text-cream/40 text-sm">{orderNumberLabel(o)}</span>
                </p>
                <p className="text-xs text-cream/40 mt-0.5">
                  {o.paymentMethod ? PAYMENT_METHOD_LABELS[o.paymentMethod] : "—"} · {formatTimestamp(o.closedAt ?? o.createdAt)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-cream">{formatBaht(o.total)}</p>
                <span className={`text-xs rounded-full px-2 py-0.5 ${STATUS_STYLES[o.status]}`}>{STATUS_LABELS[o.status]}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
