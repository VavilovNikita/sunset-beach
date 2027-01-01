"use client";

import { useEffect, useState } from "react";
import { adminRequest } from "@/lib/adminFetch";
import { formatBaht } from "@/lib/money";
import type { Folio } from "@/lib/posTypes";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { CANCELLATION_REASON_MAX, validateCancellationReason } from "@/lib/bookingStatusChange";

// Asked before a booking is saved as CANCELLED, from either booking edit form. The reason is
// required here and recorded on the cancellation's history entry (BookingStatusInput
// .cancellationReason). Not a drag, so no from/to summary - just who, and what cancelling does.
export default function CancelBookingDialog({
  bookingId,
  guestName,
  wasPaid,
  saving,
  error,
  onConfirm,
  onBack,
}: {
  bookingId: string;
  guestName: string;
  wasPaid: boolean;
  saving: boolean;
  // A failed save, shown here next to the button that triggered it.
  error: string | null;
  onConfirm: (reason: string) => void;
  onBack: () => void;
}) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  // What has already been collected is the server's figure (the folio), read when the dialog opens.
  const [paid, setPaid] = useState<{ paidTotal: string; settledOutside: string } | null>(null);
  useEffect(() => {
    let alive = true;
    adminRequest<Folio>(`/bookings/${bookingId}/folio`, undefined, "").then((r) => {
      if (alive && r.ok) setPaid({ paidTotal: r.data.paidTotal, settledOutside: r.data.settledOutside });
    });
    return () => {
      alive = false;
    };
  }, [bookingId]);
  const collected = paid ? Number(paid.paidTotal) : 0;
  const settledOutside = paid ? Number(paid.settledOutside) : 0;

  function handleConfirm() {
    const problem = validateCancellationReason(reason);
    setReasonError(problem);
    if (problem) return;
    onConfirm(reason.trim());
  }

  return (
    <ConfirmDialog
      eyebrow="Cancel booking"
      title={`Cancel ${guestName}’s booking?`}
      confirmLabel="Cancel booking"
      busyLabel="Cancelling…"
      backLabel="Keep booking"
      busy={saving}
      error={error}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      <p className="text-sm text-cream/60 -mt-3">
        The room is released for these dates
        {wasPaid ? ", and the room payment recorded for this booking is reversed in the ledger" : ""}. The guest is emailed if
        there&rsquo;s an email address for them.
      </p>
      {collected > 0 && (
        <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
          {formatBaht(paid?.paidTotal)} has already been paid on this booking. Cancelling does not refund it &mdash; once the
          booking is cancelled, an administrator records the refund on its folio.
        </p>
      )}
      {settledOutside > 0 && (
        <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
          The room was marked paid outside the system ({formatBaht(paid?.settledOutside)}); any refund is also handled outside it.
        </p>
      )}
      <p className="text-sm text-cream/60">
        The guest&rsquo;s spa appointments that are not yet paid are cancelled with the booking (a paid one is left as it is,
        and you are told). Gym sessions that have not ended are cancelled too.
      </p>
      <div>
        <label htmlFor="cancel-booking-dialog-reason" className="eyebrow text-cream/60 block mb-1">
          Reason <span className="text-coral">*</span>
        </label>
        <textarea
          id="cancel-booking-dialog-reason"
          rows={3}
          value={reason}
          maxLength={CANCELLATION_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          autoFocus
          placeholder="e.g. guest's flight was cancelled"
          className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm placeholder:text-cream/30 ${reasonError ? "border-coral" : "border-cream/20"}`}
        />
        {reasonError && <p className="text-xs text-coral mt-1">{reasonError}</p>}
      </div>
    </ConfirmDialog>
  );
}
