"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import MoneyField from "@/components/MoneyField";
import { cancelFolioPayment, refundFolio } from "@/lib/folioPaymentClient";
import { FOLIO_METHOD_LABELS, FOLIO_REASON_MAX, reasonProblem } from "@/lib/folioEntries";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { moneyProblem } from "@/lib/moneyInput";
import type { FolioPayment, FolioPaymentMethod } from "@/lib/posTypes";

// The administrator's two corrections of a folio (ADMIN only on the server too). Cancelling is for an entry that
// never happened as recorded; a refund is money that leaves the hotel now. What follows - the balance, "Room paid",
// the shift, the ledger - is worked out by the server; nothing is computed here.

export function CancelFolioEntryDialog({
  bookingId,
  entry,
  onDone,
  onBack,
}: {
  bookingId: string;
  entry: FolioPayment;
  onDone: () => void;
  onBack: () => void;
}) {
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const what = entry.kind === "REFUND" ? "refund" : "payment";

  async function handleConfirm() {
    const invalid = reasonProblem(reason);
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    setError(null);
    const result = await cancelFolioPayment(bookingId, entry.id, reason.trim());
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <ConfirmDialog
      eyebrow={`Cancel ${what}`}
      title={`Cancel the ${what} of ${formatBaht(entry.amount.replace("-", ""))} (${FOLIO_METHOD_LABELS[entry.method]}, ${formatTimestamp(entry.createdAt)})?`}
      confirmLabel={`Cancel ${what}`}
      busyLabel="Cancelling…"
      backLabel={`Keep ${what}`}
      busy={busy}
      error={error}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      <p className="text-sm text-cream/60 -mt-3">
        For an entry made by mistake. It stays in the list and in the history, and stops counting in the balance.
        {entry.kind === "PAYMENT" && " If the guest is getting money back, use Refund instead."}
      </p>
      <ReasonField value={reason} onChange={setReason} problem={problem} />
    </ConfirmDialog>
  );
}

const REFUND_METHODS: { value: FolioPaymentMethod; label: string }[] = [
  { value: "CASH", label: "Cash (from your open shift)" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other (bank transfer…)" },
];

export function RefundFolioDialog({
  bookingId,
  guestName,
  credit,
  onDone,
  onBack,
}: {
  bookingId: string;
  guestName: string;
  /** Folio.creditBalance - the most that can be refunded, and what the server checks the screen against. */
  credit: string;
  onDone: () => void;
  onBack: () => void;
}) {
  // The credit the dialog was opened with: a refresh underneath must not change what is being confirmed.
  const [shownCredit] = useState(credit);
  const [amount, setAmount] = useState(credit);
  const [method, setMethod] = useState<FolioPaymentMethod | "">("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonMissing = reasonProblem(reason);

  async function handleConfirm() {
    setTried(true);
    if (moneyProblem([amount]) || !method || reasonMissing) return;
    setBusy(true);
    setError(null);
    const result = await refundFolio(bookingId, { method, amount, reason: reason.trim(), expectedCredit: shownCredit });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <ConfirmDialog
      eyebrow="Refund"
      title={`Record a refund to ${guestName}`}
      confirmLabel="Record refund"
      busyLabel="Recording…"
      busy={busy}
      error={error}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      <p className="text-sm text-cream/60 -mt-3">
        Up to {formatBaht(shownCredit)}, what was collected beyond what is charged. This only records the refund: the money itself is
        handed over or sent by you.
      </p>
      <div className="flex gap-3 flex-wrap">
        <div>
          <label htmlFor="refund-amount" className="eyebrow text-cream/60 block mb-1">
            Amount <span className="text-coral">*</span>
          </label>
          <MoneyField
            id="refund-amount"
            required
            value={amount}
            onValueChange={setAmount}
            className="w-32 bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div className="flex-1 min-w-[10rem]">
          <label htmlFor="refund-method" className="eyebrow text-cream/60 block mb-1">
            Returned by <span className="text-coral">*</span>
          </label>
          <select
            id="refund-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as FolioPaymentMethod | "")}
            className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm ${tried && !method ? "border-coral" : "border-cream/20"}`}
          >
            <option value="">Choose…</option>
            {REFUND_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {tried && !method && <p className="text-xs text-coral mt-1">Choose how the money is returned.</p>}
        </div>
      </div>
      <ReasonField value={reason} onChange={setReason} problem={tried ? reasonMissing : null} />
    </ConfirmDialog>
  );
}

function ReasonField({ value, onChange, problem }: { value: string; onChange: (v: string) => void; problem: string | null }) {
  return (
    <div>
      <label htmlFor="folio-reason" className="eyebrow text-cream/60 block mb-1">
        Reason <span className="text-coral">*</span>
      </label>
      <textarea
        id="folio-reason"
        rows={2}
        maxLength={FOLIO_REASON_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm ${problem ? "border-coral" : "border-cream/20"}`}
      />
      {problem && <p className="text-xs text-coral mt-1">{problem}</p>}
    </div>
  );
}
