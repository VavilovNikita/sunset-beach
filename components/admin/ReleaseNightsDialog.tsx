"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { releaseHeldNights } from "@/lib/bookingOccupancyClient";
import { formatDate } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import type { HeldNights } from "@/lib/types";

// A guest checked out early with "End the stay" left unticked: the room stays sold until the old departure date. This
// gives the nights back, with the same choice about their price as at check-out. The amount is the server's.
export default function ReleaseNightsDialog({
  bookingId,
  guestName,
  held,
  onDone,
  onBack,
}: {
  bookingId: string;
  guestName: string;
  held: HeldNights;
  onDone: () => void;
  onBack: () => void;
}) {
  const [charge, setCharge] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    if (charge === null) {
      setError("Choose whether the guest pays for these nights.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await releaseHeldNights(bookingId, charge);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
  }

  return (
    <ConfirmDialog
      eyebrow="Release the room"
      title={`Release the nights ${guestName} no longer needs?`}
      confirmLabel={charge === null ? "Choose what to charge" : "Release the nights"}
      busyLabel="Releasing…"
      busy={busy}
      error={error}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      <div className="space-y-3 text-sm text-cream/80">
        <p>
          The room can be sold again from {formatDate(held.from)}. The booking ends on that date instead of {formatDate(held.to)}. Only
          undoing today&rsquo;s check-out brings the nights back.
        </p>
        <fieldset className="space-y-2">
          <legend className="text-cream/60 mb-1">
            Does the guest pay for {held.nights === 1 ? "this night" : `these ${held.nights} nights`} ({formatBaht(held.amount)})?
          </legend>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="release-charge" className="mt-1" checked={charge === false} onChange={() => setCharge(false)} />
            <span>No, take {formatBaht(held.amount)} off the booking</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="release-charge" className="mt-1" checked={charge === true} onChange={() => setCharge(true)} />
            <span>Yes, keep it as an early-departure charge</span>
          </label>
        </fieldset>
      </div>
    </ConfirmDialog>
  );
}
