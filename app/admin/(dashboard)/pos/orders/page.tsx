import Link from "next/link";
import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeast } from "@/lib/rbac";
import OrderHistoryTable from "@/components/admin/pos/OrderHistoryTable";
import type { Order, OrderDateBasis, Table } from "@/lib/posTypes";
import { addDaysToDateKey, hotelDateKey } from "@/lib/hotelDate";

export const metadata = { title: "Order history" };

export default async function OrderHistoryPage(
  props: {
    searchParams: Promise<{ from?: string; to?: string; dateBasis?: string; status?: string; tableId?: string; shiftId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // GET /orders itself has no role floor above "any authenticated staff" (the whole floor
  // already sees every table's orders), but this particular screen - unbounded lookback,
  // every status including OPEN/SENT, a staff filter - is the till-reconciliation/dispute-review
  // tool a manager reaches for, not something a WAITER/CASHIER needs a link to. The live floor
  // board (/admin/pos) already covers "what's open right now" for everyone.
  await requireRoleAtLeast("MANAGER");

  // The hotel's days, not the server's or the browser's (a UTC server is still on yesterday until 07:00 here).
  const today = hotelDateKey(new Date());
  const defaultFrom = addDaysToDateKey(today, -7);
  const { status, tableId, shiftId } = searchParams;
  // Reached from a shift's own page (?shiftId= only): the shift already bounds the list, and a
  // default week would hide the orders of a shift older than that.
  const datesFromShift = Boolean(shiftId) && !searchParams.from && !searchParams.to;
  const from = datesFromShift ? "" : searchParams.from || defaultFrom;
  const to = datesFromShift ? "" : searchParams.to || today;
  // By default the period means when an order was paid or cancelled: an order opened a month ago
  // and paid today belongs in today's takings review. "Opened" stays available for finding an
  // order by when the table sat down (and still-open orders, which have no close date).
  const dateBasis: OrderDateBasis = searchParams.dateBasis === "OPENED" ? "OPENED" : "CLOSED";

  const query = new URLSearchParams({ dateBasis });
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (status) query.set("status", status);
  if (tableId) query.set("tableId", tableId);
  if (shiftId) query.set("shiftId", shiftId);

  const [orders, tables] = await Promise.all([
    backendJson<Order[]>(`/orders?${query.toString()}`, { auth: true }),
    backendJson<Table[]>("/tables", { auth: true }),
  ]);

  return (
    <div>
      <div className="flex items-center justify-between gap-4 flex-wrap mb-8">
        <div>
          <p className="eyebrow text-sea mb-2">Restaurant</p>
          <h1 className="font-display italic text-3xl">Order history</h1>
        </div>
        <Link href="/admin/pos" className="text-sm text-sea hover:text-coral transition-colors underline underline-offset-4">
          Tables &amp; tickets →
        </Link>
      </div>

      {shiftId && (
        <p className="text-sm text-cream/60 mb-6 bg-ink2/40 border border-cream/10 rounded-xl px-4 py-3">
          Showing only orders paid during one shift.{" "}
          <Link
            href={`/admin/pos/orders?dateBasis=${dateBasis}`}
            className="text-sea hover:text-coral transition-colors underline underline-offset-4"
          >
            Clear that filter
          </Link>
        </p>
      )}

      <form method="get" className="flex flex-wrap items-end gap-4 mb-8 bg-ink2/40 border border-cream/10 rounded-xl p-4">
        {shiftId && <input type="hidden" name="shiftId" value={shiftId} />}
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">Dates are</span>
          <select
            name="dateBasis"
            defaultValue={dateBasis}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          >
            <option value="CLOSED">Paid / closed</option>
            <option value="OPENED">Opened</option>
          </select></label>
        </div>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">From</span>
          <input
            type="date"
            name="from"
            defaultValue={from}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          /></label>
        </div>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">To</span>
          <input
            type="date"
            name="to"
            defaultValue={to}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          /></label>
        </div>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">Status</span>
          <select
            name="status"
            defaultValue={status ?? ""}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All</option>
            <option value="OPEN">Open</option>
            <option value="SENT">Sent</option>
            <option value="PAID">Paid</option>
            <option value="CANCELLED">Cancelled</option>
          </select></label>
        </div>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">Table</span>
          <select
            name="tableId"
            defaultValue={tableId ?? ""}
            className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All tables</option>
            {/* Restaurant/bar tables only: spa treatment tables ("1", "2") read as restaurant
                tables here. The full list still labels spa orders in the table below. */}
            {tables.filter((t) => t.zone !== "SPA").map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select></label>
        </div>
        <button
          type="submit"
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium"
        >
          Filter
        </button>
      </form>

      {dateBasis === "CLOSED" && (status === "OPEN" || status === "SENT") && (
        <p className="text-sm text-amber-400 mb-6">
          Open and sent orders have no close date yet - switch &ldquo;Dates are&rdquo; to Opened to find them.
        </p>
      )}

      <OrderHistoryTable orders={orders} tables={tables} />
    </div>
  );
}
