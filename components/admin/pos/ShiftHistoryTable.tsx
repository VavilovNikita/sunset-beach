"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CloseShiftDialog from "@/components/admin/pos/CloseShiftDialog";
import type { ShiftListItem } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { longOpenLabel } from "@/lib/posOrders";
import { countedCashLabel, discrepancyLabel, isLongOpenShift } from "@/lib/shiftReconciliation";
import { formatBaht } from "@/lib/money";

// The staff filter is client-side, not a second round trip with `staffId` set - GET /shifts
// already returns every shift in the chosen date range (staff count × working days is a small
// dataset, not audit-log scale), so narrowing to one person is just hiding rows already in hand.
// The dropdown's options come from those same rows (distinct openedByUserId/openedByEmail
// pairs) rather than GET /users, which is ADMIN-only - a MANAGER running this page couldn't
// fetch that list anyway.
export default function ShiftHistoryTable({ shifts }: { shifts: ShiftListItem[] }) {
  const router = useRouter();
  const [staffFilter, setStaffFilter] = useState("");
  const [closing, setClosing] = useState<ShiftListItem | null>(null);
  // What the close just said: other staff's open orders that were left open.
  const [closeNotice, setCloseNotice] = useState<string | null>(null);
  const now = new Date();

  const staffOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const s of shifts) byId.set(s.openedByUserId, s.openedByName || s.openedByEmail);
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [shifts]);

  const filtered = staffFilter ? shifts.filter((s) => s.openedByUserId === staffFilter) : shifts;

  if (shifts.length === 0) {
    return <p className="text-sm text-cream/50">No shifts in this period.</p>;
  }

  return (
    <div>
      {closeNotice && (
        <p role="status" className="mb-4 text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
          {closeNotice}
        </p>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="text-sm text-cream/60 mr-auto">
          {filtered.length} {filtered.length === 1 ? "shift" : "shifts"}
        </p>
        <label htmlFor="shift-history-staff" className="text-sm text-cream/60">Show</label>
        <select
          id="shift-history-staff"
          value={staffFilter}
          onChange={(e) => setStaffFilter(e.target.value)}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All staff</option>
          {staffOptions.map(([id, email]) => (
            <option key={id} value={id}>
              {email}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-cream/50">No shifts for this staff member in this period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left eyebrow text-cream/40 border-b border-cream/10">
                <th className="py-2 pr-4 font-normal">Opened</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Staff</th>
                <th className="py-2 pr-4 font-normal">Status</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Cash</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Card</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Room charge</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Cash for bookings</th>
                <th className="py-2 pr-4 font-normal text-right">Expected</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Counted</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal text-right">Discrepancy</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const discrepancy = s.discrepancy !== null ? Number(s.discrepancy) : null;
                return (
                  <tr key={s.id} className="border-b border-cream/5">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <Link
                        href={`/admin/pos/shifts/${s.id}`}
                        className="text-sea hover:text-coral transition-colors underline underline-offset-4"
                      >
                        {formatTimestamp(s.openedAt)}
                      </Link>
                      <span className="lg:hidden block text-xs text-cream/50">{s.openedByName || s.openedByEmail}</span>
                    </td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-cream/70" title={s.openedByEmail}>
                      {s.openedByName || s.openedByEmail}
                    </td>
                    <td className="py-3 pr-4 text-cream/70 whitespace-nowrap">
                      {s.status === "OPEN" ? "Open" : "Closed"}
                      {isLongOpenShift(s, now) && <span className="text-amber-400"> · {longOpenLabel(s.openedAt, now)}</span>}
                      {/* This page is MANAGER+, and a manager may close anybody's shift. */}
                      {s.status === "OPEN" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCloseNotice(null);
                            setClosing(s);
                          }}
                          aria-label={`Close the shift of ${s.openedByName || s.openedByEmail} opened ${formatTimestamp(s.openedAt)}`}
                          className="ml-3 rounded-full border border-cream/25 hover:border-coral transition-colors px-3 py-1 min-h-[32px] text-xs text-cream"
                        >
                          Close
                        </button>
                      )}
                    </td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-right text-cream/70">{formatBaht(s.totals.cash)}</td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-right text-cream/70">{formatBaht(s.totals.card)}</td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-right text-cream/70">
                      {formatBaht(s.totals.roomCharge)}
                    </td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-right text-cream/70">{formatBaht(s.totals.folioCash ?? 0)}</td>
                    <td className="py-3 pr-4 text-right text-cream/70">
                      {formatBaht(s.expectedCash)}
                      {discrepancy !== null && (
                        <span className={`lg:hidden block text-xs ${discrepancy === 0 ? "text-cream/50" : "text-coral"}`}>{discrepancyLabel(s)}</span>
                      )}
                    </td>
                    <td className="hidden lg:table-cell py-3 pr-4 text-right text-cream/70">
                      {countedCashLabel(s)}
                    </td>
                    <td
                      className={`hidden lg:table-cell py-3 pr-4 text-right font-medium ${
                        discrepancy === null ? "text-cream/40" : discrepancy === 0 ? "text-cream/50" : "text-coral"
                      }`}
                    >
                      {discrepancyLabel(s)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {closing && (
        <CloseShiftDialog
          shiftId={closing.id}
          openedByName={closing.openedByName || closing.openedByEmail}
          onBack={() => setClosing(null)}
          onClosed={(warning) => {
            setClosing(null);
            setCloseNotice(warning);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
