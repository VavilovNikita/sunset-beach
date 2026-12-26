"use client";

import MoneyField from "@/components/MoneyField";
import { moneyProblem } from "@/lib/moneyInput";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordFolioPayment } from "@/lib/folioPaymentClient";
import type { FolioPayment, FolioPaymentMethod } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { afterFolioPayment, followOutstanding, startFolioAmount, typeFolioAmount } from "@/lib/folioAmount";

const METHODS: FolioPaymentMethod[] = ["CASH", "CARD", "OTHER"];

// Takes money against a booking's folio - room, early-departure charge and POS room charges alike,
// up to the folio's balanceDue (`outstanding`). Payments go to POS charges first, then the room;
// once the room is covered the backend marks the booking PAID itself, so the desk never has to
// flip the status by hand after collecting. Cash recorded here counts in the recorder's open cash
// shift. This page already gates on CASHIER+ before rendering at all, so there's no additional
// role check here.
export default function FolioPaymentPanel({
  bookingId,
  outstanding,
  payments,
}: {
  bookingId: string;
  outstanding: string;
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
            <div key={p.id} className="flex items-center justify-between text-xs text-cream/50">
              <span>
                {p.method} · {formatTimestamp(p.createdAt)}
              </span>
              <span>{formatBaht(p.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {owed > 0 && (
        <form onSubmit={handleSubmit} className="flex items-end gap-2 flex-wrap">
          <div>
            <label className="eyebrow text-cream/50 block mb-1 text-[0.65rem]">Amount collected</label>
            <MoneyField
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
            <label className="eyebrow text-cream/50 block mb-1 text-[0.65rem]">Method</label>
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
                  {m}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={saving || refreshing || moneyBlocked !== null}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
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
