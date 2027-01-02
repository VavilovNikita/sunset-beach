"use client";

import { useState } from "react";
import { moneyProblem } from "@/lib/moneyInput";
import { adminRequest, adminJsonInit } from "@/lib/adminFetch";
import MoneyField from "@/components/MoneyField";
import UnsettledOrdersNotice, { useUnsettledOrders } from "@/components/pos/UnsettledOrdersNotice";
import { splitUnsettledOrders } from "@/lib/shiftOrders";
import { closeNoteMissing, closeNoteProblem, closeNoteReason, closeNoteRequired, reconcileCash } from "@/lib/shiftReconciliation";
import type { ShiftSummary } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";

// Counting a drawer and closing its shift, in the office admin: the same fields and the same rules for one's own shift
// (ShiftPanel) and for another person's, closed by a manager from Shift history (CloseShiftButton) - a drawer that
// does not match needs a note, the shift's own open orders block the close.

// `onRefused` reads the shift again: a 409 can mean that money came in or went out while the drawer was being counted.
export function useShiftClose(
  shift: ShiftSummary | null,
  onClosed: (closed: { id: string; warning: string | null }) => void,
  onRefused: () => void
) {
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // POST /shifts/{id}/close 409s while an order opened by this shift's cashier is still OPEN/SENT;
  // the server's message names them, shown with the orders themselves (UnsettledOrdersNotice) when there are any.
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const unsettled = useUnsettledOrders(adminRequest, shift?.status === "OPEN");
  const closeBlocked = splitUnsettledOrders(unsettled ?? [], shift?.openedByUserId).blocking.length > 0;

  const moneyBlocked = moneyProblem([counted]);
  const [noteProblem, setNoteProblem] = useState<string | null>(null);

  async function submit() {
    if (!shift || moneyBlocked) return;
    const { discrepancy } = reconcileCash(shift, counted);
    if (closeNoteMissing(discrepancy, notes)) {
      setNoteProblem(closeNoteProblem(discrepancy));
      return;
    }
    setSubmitting(true);
    setError(null);
    setBlockedMessage(null);

    const result = await adminRequest<ShiftSummary>(
      `/shifts/${shift.id}/close`,
      adminJsonInit("POST", {
        closingCashCounted: counted ? Number(counted) : undefined,
        notes: notes || undefined,
        expectedCash: shift.expectedCash,
      }),
      "Could not close shift."
    );

    setSubmitting(false);

    if (!result.ok) {
      if (result.status === 409) {
        setBlockedMessage(result.error);
        onRefused();
        return;
      }
      setError(result.error);
      return;
    }
    onClosed({ id: result.data.id, warning: result.data.warning ?? null });
  }

  return { counted, setCounted, notes, setNotes, submitting, error, blockedMessage, unsettled, closeBlocked, moneyBlocked, noteProblem, setNoteProblem, submit };
}

export function DiscrepancyBlock({ expectedCash, counted, discrepancy }: { expectedCash: number; counted: number | null; discrepancy: number | null }) {
  if (counted === null) return null;
  const isOff = discrepancy !== null && discrepancy !== 0;
  return (
    <div className={`max-w-md rounded-xl px-5 py-3 space-y-1 border ${isOff ? "bg-coral/10 border-coral/40" : "bg-ink2/40 border-cream/10"}`}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-cream/60">Expected cash</span>
        <span className="text-cream">{formatBaht(expectedCash)}</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-cream/60">Counted cash</span>
        <span className="text-cream">{formatBaht(counted)}</span>
      </div>
      <div className="flex items-center justify-between pt-1 border-t border-cream/10">
        <span className={`text-sm font-medium ${isOff ? "text-coral" : "text-cream/50"}`}>Discrepancy</span>
        <span className={`text-base font-medium ${isOff ? "text-coral" : "text-cream/50"}`}>
          {discrepancy === 0 ? "None" : `${discrepancy! > 0 ? "+" : "−"}${formatBaht(Math.abs(discrepancy!))}`}
        </span>
      </div>
    </div>
  );
}

export function ShiftCloseFields({
  shift,
  close,
  ownerName,
}: {
  shift: ShiftSummary;
  close: ReturnType<typeof useShiftClose>;
  // Whose shift it is, when it need not be the reader's own (closing from Shift history).
  ownerName?: string;
}) {
  const reconciled = reconcileCash(shift, close.counted);
  return (
    <>
      <div>
        <label htmlFor="shift-counted" className="eyebrow text-cream/60 block mb-1">Counted cash (฿)</label>
        <MoneyField id="shift-counted"
          aria-label="Counted cash"
          value={close.counted}
          onValueChange={close.setCounted}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        />
      </div>
      {/* Live, before submitting - a counting mistake is caught while the drawer is still
          open, not after reading it back from the audit log. */}
      <DiscrepancyBlock {...reconciled} />
      <div>
        <label htmlFor="shift-close-notes" className="eyebrow text-cream/60 block mb-1">Notes{closeNoteRequired(reconciled.discrepancy) && <span className="text-coral"> * {closeNoteReason(reconciled.discrepancy)}</span>}
        </label>
        <textarea id="shift-close-notes"
          rows={2}
          aria-label="Notes"
          aria-required={closeNoteRequired(reconciled.discrepancy)}
          value={close.notes}
          onChange={(e) => {
            close.setNotes(e.target.value);
            close.setNoteProblem(null);
          }}
          aria-invalid={close.noteProblem ? true : undefined}
          className={`w-full bg-transparent border-b py-2 text-cream text-sm focus:outline-none focus:border-coral resize-none ${close.noteProblem ? "border-coral" : "border-cream/25"}`}
        />
        {close.noteProblem && <p className="text-sm text-coral mt-1" role="alert">{close.noteProblem}</p>}
      </div>
      {close.unsettled && (
        <UnsettledOrdersNotice
          orders={close.unsettled}
          shiftOpenerId={shift.openedByUserId}
          ownerName={ownerName}
          orderHref={(id) => `/admin/pos/orders/${id}`}
        />
      )}
      {close.blockedMessage && !close.closeBlocked && (
        <p className="text-sm text-coral">
          Can&rsquo;t close — {close.blockedMessage}
        </p>
      )}
      {close.error && <p className="text-sm text-coral">{close.error}</p>}
    </>
  );
}
