"use client";

import MoneyField from "@/components/MoneyField";
import { moneyProblem } from "@/lib/moneyInput";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordFolioPayment } from "@/lib/folioPaymentClient";
import type { FolioPayment, FolioPaymentMethod } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { FOLIO_METHOD_LABELS, folioEntryLabel, mayCancelEntry } from "@/lib/folioEntries";
import { CancelFolioEntryDialog, RefundFolioDialog } from "@/components/admin/FolioCorrectionDialogs";
import { afterFolioPayment, followOutstanding, startFolioAmount, typeFolioAmount } from "@/lib/folioAmount";

const METHODS: FolioPaymentMethod[] = ["CASH", "CARD", "OTHER"];

// Takes money against a booking's folio - room, early-departure charge and POS room charges alike,
// up to the folio's balanceDue (`outstanding`). Payments go to POS charges first, then the room;
// once the room is covered the backend marks the booking PAID itself, so the desk never has to
// flip the status by hand after collecting. Cash recorded here counts in the recorder's open cash
// shift, and is refused without one. This page already gates on CASHIER+ before rendering at all, so there's no additional
// role check here.
export default function FolioPaymentPanel({
  bookingId,
  outstanding,
  payments,
  credit,
  guestName,
  isAdmin,
}: {
  bookingId: string;
  outstanding: string;
  /** Folio.creditBalance: collected beyond what is charged, the most that can be refunded. */
  credit: string;
  guestName: string;
  /** Cancelling a payment and refunding are the administrator's (the server's rule too). */
  isAdmin: boolean;
  /** null when the list could not be loaded. */
  payments: FolioPayment[] | null;
}) {
  const router = useRouter();
  const owed = Number(outstanding);
  const [box, setBox] = useState(() => startFolioAmount(outstanding));
  // The balance moved under this page (relocation, reprice, extension): an untouched amount follows it.
  const current = followOutstanding(box, outstanding);
  if (current !== box) setBox(current);
  const amount = current.amount;
  const [method, setMethod] = useState<FolioPaymentMethod>("CASH");
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Held from the click until the refreshed page has arrived, so a double click cannot send one payment twice.
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  // A refusal is about the balance it was refused against: when the page's balance or payments move
  // (this form's own success, a mark-paid, a relocation, another desk), the refusal is out of date.
  const [errorFor, setErrorFor] = useState(`${outstanding}|${payments?.length}`);
  if (errorFor !== `${outstanding}|${payments?.length}`) {
    setErrorFor(`${outstanding}|${payments?.length}`);
    if (error) setError(null);
  }

  const moneyBlocked = moneyProblem([amount]);
  const [cancelling, setCancelling] = useState<FolioPayment | null>(null);
  const [refunding, setRefunding] = useState(false);

  function corrected() {
    setCancelling(null);
    setRefunding(false);
    setError(null);
    startRefresh(() => {
      router.refresh();
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current || moneyBlocked) return;
    sending.current = true;
    setSaving(true);
    setError(null);
    const result = await recordFolioPayment(bookingId, { method, amount }, payments && payments.map((p) => p.id));
    setSaving(false);
    if (!result.ok) {
      sending.current = false;
      setError(result.error);
      return;
    }
    setError(null);
    setBox(afterFolioPayment(current));
    startRefresh(() => {
      router.refresh();
    });
    sending.current = false;
  }

  return (
    <div className="mt-4 space-y-3">
      {payments === null && <p className="text-sm text-coral">Couldn&rsquo;t load the payments recorded so far — reload to see them.</p>}
      {payments !== null && payments.length > 0 && (
        <div className="space-y-1">
          {payments.map((p) => (
            <div key={p.id} className="flex items-start justify-between gap-4 text-xs text-cream/50">
              <span className="min-w-0 break-words">
                <span className={p.cancelled ? "line-through" : undefined}>
                  {folioEntryLabel(p)} · {formatTimestamp(p.createdAt)}
                </span>
                {p.reason && <span className="block text-cream/40">{p.reason}</span>}
              </span>
              <span className="flex items-center gap-3 shrink-0">
                {mayCancelEntry(p, isAdmin) && (
                  <button
                    type="button"
                    onClick={() => setCancelling(p)}
                    disabled={saving || refreshing}
                    className="underline underline-offset-2 hover:text-cream disabled:opacity-60"
                  >
                    Cancel {p.kind === "REFUND" ? "refund" : "payment"}
                  </button>
                )}
                <span className={p.cancelled ? "line-through" : undefined}>{formatBaht(p.amount)}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {isAdmin && Number(credit) > 0 && (
        <button
          type="button"
          onClick={() => setRefunding(true)}
          disabled={refreshing}
          className="rounded-full border border-cream/30 hover:bg-cream/10 transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
        >
          Refund
        </button>
      )}
      {cancelling && (
        <CancelFolioEntryDialog bookingId={bookingId} entry={cancelling} onDone={corrected} onBack={() => setCancelling(null)} />
      )}
      {refunding && (
        <RefundFolioDialog
          bookingId={bookingId}
          guestName={guestName}
          credit={credit}
          onDone={corrected}
          onBack={() => setRefunding(false)}
        />
      )}

      {owed > 0 && (
        <form onSubmit={handleSubmit} className="flex items-start gap-2 flex-wrap">
          <div>
            <label htmlFor="folio-payment-amount" className="eyebrow text-cream/50 block mb-1 text-[0.65rem]">Amount collected</label>
            <MoneyField id="folio-payment-amount"
              required
              value={amount}
              onValueChange={(v) => {
                setError(null);
                setBox(typeFolioAmount(current, v));
              }}
              className="w-28 bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block"><span className="eyebrow text-cream/50 block mb-1 text-[0.65rem]">Method</span>
            <select
              value={method}
              onChange={(e) => {
                setError(null);
                setMethod(e.target.value as FolioPaymentMethod);
              }}
              className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm"
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {FOLIO_METHOD_LABELS[m]}
                </option>
              ))}
            </select></label>
          </div>
          <button
            type="submit"
            disabled={saving || refreshing || moneyBlocked !== null}
            className="mt-5 rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
          >
            {saving ? "Recording…" : "Record payment"}
          </button>
        </form>
      )}
      {moneyBlocked && owed > 0 && <p className="text-sm text-coral" role="alert">{moneyBlocked}</p>}
      {error && <p className="text-sm text-coral" role="alert">{error}</p>}
    </div>
  );
}
