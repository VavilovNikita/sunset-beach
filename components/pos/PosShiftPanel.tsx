"use client";

import MoneyField from "@/components/MoneyField";
import { moneyProblem } from "@/lib/moneyInput";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCurrentShift } from "@/lib/useCurrentShift";
import ShiftNotLoaded from "@/components/ShiftNotLoaded";
import { posRequest } from "@/lib/pos/posFetch";
import UnsettledOrdersNotice, { useUnsettledOrders } from "@/components/pos/UnsettledOrdersNotice";
import { splitUnsettledOrders } from "@/lib/shiftOrders";
import { openShift, closeShift } from "@/lib/pos/shiftsClient";
import { closeNoteMissing, closeNoteProblem, closeNoteReason, closeNoteRequired, isLongOpenShift, reconcileCash, shiftOpeningFacts } from "@/lib/shiftReconciliation";
import { longOpenLabel } from "@/lib/posOrders";
import PosAttributedConfirm from "@/components/pos/PosAttributedConfirm";
import type { Role } from "@/lib/session";
import type { ShiftSummary } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";

const ROLE_LABELS: Record<Role, string> = { WAITER: "Waiter", CASHIER: "Cashier", MANAGER: "Manager", ADMIN: "Admin" };

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-ink2 border border-cream/10 rounded-2xl p-4">
      <p className="eyebrow text-cream/50 mb-1">{label}</p>
      <p className="font-display italic text-xl text-coral">{value}</p>
    </div>
  );
}

// Same facts as the admin ShiftPanel's header: who opened this drawer, when, with how much.
function OpeningFacts({ shift }: { shift: ShiftSummary }) {
  const facts = shiftOpeningFacts(shift);
  return (
    <dl className="bg-ink2 border border-cream/10 rounded-2xl px-4 py-3 mb-4 space-y-1.5 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-cream/50 shrink-0">Opened by</dt>
        <dd className="text-cream truncate">{facts.openedBy}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-cream/50 shrink-0">Opened at</dt>
        <dd className="text-cream">{facts.openedAt}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-cream/50 shrink-0">Opening cash float</dt>
        <dd className="text-cream">{facts.openingFloat}</dd>
      </div>
      {isLongOpenShift(shift, new Date()) && (
        <p className="text-amber-400 pt-1">
          {longOpenLabel(shift.openedAt, new Date()).replace("Open", "Shift open")} — longer than a day. Count the drawer and close it.
        </p>
      )}
    </dl>
  );
}

function DiscrepancyBlock({ expectedCash, counted, discrepancy }: { expectedCash: number; counted: number | null; discrepancy: number | null }) {
  if (counted === null) return null;
  const isOff = discrepancy !== null && discrepancy !== 0;
  return (
    <div className={`rounded-xl px-4 py-3 space-y-1 border ${isOff ? "bg-coral/10 border-coral/40" : "bg-ink2 border-cream/10"}`}>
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

// Same logic as the admin ShiftPanel (per-user /shifts/current, 409 on close means "something is
// still open somewhere in the system") — no CSV export link here, that's a desktop/manager task
// staying in the admin section. Closing (a money-affecting action - it reconciles this cashier's
// cash drawer against everything they took during the shift) is a two-step review-then-confirm,
// same pattern as order payment, so the identity it'll be recorded under is shown right before
// it's committed - see PosAttributedConfirm's comment for why that matters on a shared device.
export default function PosShiftPanel({ actorEmail, actorRole }: { actorEmail: string; actorRole: Role }) {
  // The notice above this panel (LongOpenShiftNotice) is drawn by the server from who has a shift open, so the
  // page is read again after opening or closing one.
  const router = useRouter();
  const { shift, status, error: loadError, reload, show } = useCurrentShift();
  const [openingFloat, setOpeningFloat] = useState("");
  const [closingCounted, setClosingCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [noteProblem, setNoteProblem] = useState<string | null>(null);
  const [reviewingClose, setReviewingClose] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The server's 409 message when this shift's own open orders stand in the way; null otherwise.
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  // The close response's warning: other staff's open orders that were left open.
  const [closeWarning, setCloseWarning] = useState<string | null>(null);

  const unsettled = useUnsettledOrders(posRequest, shift?.status === "OPEN");
  const closeBlocked = splitUnsettledOrders(unsettled ?? [], shift?.openedByUserId).blocking.length > 0;

  const openBlocked = moneyProblem([openingFloat]);
  const closeMoneyBlocked = moneyProblem([closingCounted]);

  async function handleOpen(e: React.FormEvent) {
    e.preventDefault();
    if (openBlocked) return;
    setSubmitting(true);
    setError(null);
    const result = await openShift({ openingCashFloat: openingFloat ? Number(openingFloat) : undefined });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await show(result.data.id);
    router.refresh();
  }

  function handleReviewClose(e: React.FormEvent) {
    e.preventDefault();
    if (closeMoneyBlocked) return;
    setError(null);
    setBlockedMessage(null);
    const discrepancy = shift ? reconcileCash(shift, closingCounted).discrepancy : 0;
    if (closeNoteMissing(discrepancy, notes)) {
      setNoteProblem(closeNoteProblem(discrepancy));
      return;
    }
    setNoteProblem(null);
    setReviewingClose(true);
  }

  async function handleConfirmClose() {
    if (!shift) return;
    setSubmitting(true);
    setError(null);
    setBlockedMessage(null);
    const result = await closeShift(shift.id, {
      closingCashCounted: closingCounted ? Number(closingCounted) : undefined,
      notes: notes || undefined,
    });
    setSubmitting(false);
    if (!result.ok) {
      if (result.status === 409) {
        setBlockedMessage(result.error);
        return;
      }
      setError(result.error);
      return;
    }
    setCloseWarning(result.data.warning ?? null);
    setReviewingClose(false);
    await show(result.data.id);
    router.refresh();
  }

  if (status === "loading") {
    return <p className="p-4 text-sm text-cream/50">Loading…</p>;
  }

  if (status === "failed") {
    return (
      <div className="p-4">
        <ShiftNotLoaded error={loadError} onRetry={reload} />
      </div>
    );
  }

  if (!shift) {
    return (
      <form onSubmit={handleOpen} className="p-4 space-y-4">
        <p className="eyebrow text-cream/60">Open a shift</p>
        <div>
          <label className="eyebrow text-cream/60 block mb-1">Opening cash float (฿)</label>
          <MoneyField
            value={openingFloat}
            onValueChange={setOpeningFloat}
            className="w-full bg-ink2 border border-cream/20 rounded-xl px-4 py-3 text-cream text-base focus:outline-none focus:border-coral"
          />
          <p className="text-xs text-cream/40 mt-1">Cash in the drawer before the first sale — the close is counted against it.</p>
        </div>
        {error && <p className="text-sm text-coral">{error}</p>}
        {openBlocked && <p className="text-sm text-coral" role="alert">{openBlocked}</p>}
        <button
          type="submit"
          disabled={submitting || openBlocked !== null}
          className="w-full rounded-xl bg-coral active:bg-coraldeep transition-colors py-3.5 text-base font-medium disabled:opacity-60"
        >
          {submitting ? "Opening…" : "Open shift"}
        </button>
      </form>
    );
  }

  const reconciled = reconcileCash(shift, closingCounted);

  return (
    <div className="p-4">
      <OpeningFacts shift={shift} />
      <div className="grid grid-cols-2 gap-3 mb-6">
        <StatTile label="Cash" value={`${formatBaht(shift.totals.cash)}`} />
        <StatTile label="Card" value={`${formatBaht(shift.totals.card)}`} />
        <StatTile label="Room charge" value={`${formatBaht(shift.totals.roomCharge)}`} />
        <StatTile label="Payments" value={String(shift.totals.paymentCount)} />
        {Number(shift.totals.folioCash ?? 0) !== 0 && (
          <StatTile label="Folio cash (reception)" value={`${formatBaht(shift.totals.folioCash)}`} />
        )}
      </div>

      {/* Paid orders vanish from the live floor board (/pos only shows OPEN/SENT) - this is the
          way back to one for a dispute or a "what did we actually charge" lookup. */}
      <Link
        href={`/pos/orders?shiftId=${shift.id}`}
        className="flex items-center min-h-11 text-sm text-sea active:text-coral transition-colors underline underline-offset-4 mb-6"
      >
        Orders in this shift →
      </Link>

      {shift.status === "OPEN" ? (
        reviewingClose ? (
          <div className="space-y-3">
            <DiscrepancyBlock {...reconciled} />
            <PosAttributedConfirm
              title="Close shift"
              detail={closingCounted ? `${formatBaht(closingCounted)} counted` : "Cash not counted"}
              actorEmail={actorEmail}
              actorRole={ROLE_LABELS[actorRole]}
              confirmLabel="Confirm close"
              busy={submitting}
              error={blockedMessage ? null : error}
              onConfirm={handleConfirmClose}
              onCancel={() => {
                setReviewingClose(false);
                setError(null);
                setBlockedMessage(null);
              }}
            />
          </div>
        ) : (
          <form onSubmit={handleReviewClose} className="space-y-4">
            <p className="eyebrow text-cream/60">Close shift</p>
            <div>
              <label className="eyebrow text-cream/60 block mb-1">Counted cash (฿)</label>
              <MoneyField
                value={closingCounted}
                onValueChange={setClosingCounted}
                className="w-full bg-ink2 border border-cream/20 rounded-xl px-4 py-3 text-cream text-base focus:outline-none focus:border-coral"
              />
            </div>
            {/* Live, before the cashier even reviews the close - catching a counting mistake
                here means it's caught while the drawer is still open, not after. */}
            <DiscrepancyBlock {...reconciled} />
            <div>
              <label className="eyebrow text-cream/60 block mb-1">
                Notes{closeNoteRequired(reconciled.discrepancy) && <span className="text-coral"> * {closeNoteReason(reconciled.discrepancy)}</span>}
              </label>
              <textarea
                rows={2}
                aria-required={closeNoteRequired(reconciled.discrepancy)}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setNoteProblem(null);
                }}
                aria-invalid={noteProblem ? true : undefined}
                className={`w-full bg-ink2 border rounded-xl px-4 py-3 text-cream text-base focus:outline-none focus:border-coral resize-none ${noteProblem ? "border-coral" : "border-cream/20"}`}
              />
              {noteProblem && <p className="text-sm text-coral mt-1" role="alert">{noteProblem}</p>}
            </div>
            {unsettled && <UnsettledOrdersNotice orders={unsettled} shiftOpenerId={shift?.openedByUserId} orderHref={(id) => `/pos/orders/${id}`} />}
            {closeMoneyBlocked && <p className="text-sm text-coral" role="alert">{closeMoneyBlocked}</p>}
            <button
              type="submit"
              disabled={closeBlocked || closeMoneyBlocked !== null}
              className="w-full rounded-xl bg-coral active:bg-coraldeep transition-colors py-3.5 text-base font-medium disabled:opacity-50"
            >
              Review &amp; close
            </button>
          </form>
        )
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-cream/50">Shift closed.</p>
          {closeWarning && <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">{closeWarning}</p>}
          <DiscrepancyBlock {...reconciled} />
        </div>
      )}

      {blockedMessage && (
        <p className="mt-3 text-sm text-coral">
          Can&rsquo;t close — {blockedMessage}{" "}
          <Link href="/pos" className="inline-flex items-center min-h-11 underline underline-offset-4">
            View orders →
          </Link>
        </p>
      )}
    </div>
  );
}
