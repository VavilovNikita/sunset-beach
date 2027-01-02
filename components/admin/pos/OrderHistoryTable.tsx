"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { STATUS_LABELS, STATUS_STYLES, PAYMENT_METHOD_LABELS, orderNumberLabel, ticketTitle } from "@/lib/posOrders";
import type { Order, Table } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { staffName } from "@/lib/staffName";

// Staff filter is client-side, narrowing rows already fetched for the chosen period/status/table -
// same reasoning as ShiftHistoryTable: GET /users is ADMIN-only, so the dropdown's options come
// from the names on the rows themselves, not a separate staff lookup.
export default function OrderHistoryTable({ orders, tables }: { orders: Order[]; tables: Table[] }) {
  const [staffFilter, setStaffFilter] = useState("");

  const tablesById = useMemo(() => new Map(tables.map((t) => [t.id, t])), [tables]);

  const staffOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const o of orders) byId.set(o.openedByUserId, staffName(o.openedByName, o.openedByEmail));
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [orders]);

  const filtered = staffFilter ? orders.filter((o) => o.openedByUserId === staffFilter) : orders;

  if (orders.length === 0) {
    return <p className="text-sm text-cream/50">No orders match these filters.</p>;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="text-sm text-cream/60 mr-auto">
          {filtered.length} {filtered.length === 1 ? "order" : "orders"}
        </p>
        <label htmlFor="order-history-staff" className="text-sm text-cream/60">Show</label>
        <select
          id="order-history-staff"
          value={staffFilter}
          onChange={(e) => setStaffFilter(e.target.value)}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All staff</option>
          {staffOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-cream/50">No orders for this staff member in these filters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left eyebrow text-cream/40 border-b border-cream/10">
                <th className="py-2 pr-4 font-normal">Order</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Opened</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Paid / closed</th>
                <th className="py-2 pr-4 font-normal">Table / Guest</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Staff</th>
                <th className="py-2 pr-4 font-normal">Status</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Payment</th>
                <th className="py-2 pr-4 font-normal text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="border-b border-cream/5">
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <Link
                      href={`/admin/pos/orders/${o.id}`}
                      className="tap-target text-sea hover:text-coral transition-colors underline underline-offset-4"
                    >
                      {orderNumberLabel(o)}
                    </Link>
                    <span className="lg:hidden block text-xs text-cream/50">{formatTimestamp(o.createdAt)}</span>
                    {o.voids.length > 0 && <span className="ml-2 text-xs text-amber-400">{o.voids.length} void{o.voids.length === 1 ? "" : "s"}</span>}
                  </td>
                  <td className="hidden lg:table-cell py-3 pr-4 whitespace-nowrap text-cream/70">{formatTimestamp(o.createdAt)}</td>
                  <td className="hidden lg:table-cell py-3 pr-4 whitespace-nowrap text-cream/70">{o.closedAt ? formatTimestamp(o.closedAt) : "—"}</td>
                  <td className="py-3 pr-4 text-cream/70">
                    {o.tableId ? (tablesById.get(o.tableId)?.label ?? "Deleted table") : ticketTitle(o)}
                  </td>
                  <td className="hidden lg:table-cell py-3 pr-4 text-cream/70" title={o.openedByEmail}>
                    {staffName(o.openedByName, o.openedByEmail)}
                  </td>
                  <td className="py-3 pr-4">
                    <span className={`text-xs rounded-full px-2.5 py-1 ${STATUS_STYLES[o.status]}`}>{STATUS_LABELS[o.status]}</span>
                    {o.paymentMethod && <span className="lg:hidden block mt-1 text-xs text-cream/50">{PAYMENT_METHOD_LABELS[o.paymentMethod]}</span>}
                  </td>
                  <td className="hidden lg:table-cell py-3 pr-4 text-cream/70">{o.paymentMethod ? PAYMENT_METHOD_LABELS[o.paymentMethod] : "—"}</td>
                  <td className="py-3 pr-4 text-right text-cream/70">{formatBaht(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
