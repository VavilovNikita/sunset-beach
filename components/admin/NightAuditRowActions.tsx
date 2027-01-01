"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import CheckOutDialog from "@/components/admin/CheckOutDialog";
import NoShowExplanation from "@/components/admin/NoShowExplanation";
import { checkInBooking, markBookingNoShow } from "@/lib/bookingOccupancyClient";

// The quick answers on a night-audit row itself: a missed arrival turned up late (check in) or never came (mark
// no-show), a missed departure has left (check out, the same dialog as on Today). Each behind a confirmation.
// Cancelling and extending remain on the booking page, one click away.
export default function NightAuditRowActions({
  bookingId,
  guestName,
  roomNeededReason,
  canCheckIn,
  canMarkNoShow,
  checkOut = null,
}: {
  bookingId: string;
  guestName: string;
  // The server's sentence when today's part of the stay has no room yet (check-in would be refused), else null.
  roomNeededReason: string | null;
  canCheckIn: boolean;
  canMarkNoShow: boolean;
  // The booked departure of a guest still in the house: the row then offers the check-out. Null otherwise.
  checkOut?: string | null;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"checkin" | "noshow" | "checkout" | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!canCheckIn && !canMarkNoShow && checkOut === null) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canCheckIn && (
        <button
          type="button"
          onClick={() => setDialog("checkin")}
          disabled={roomNeededReason !== null}
          title={roomNeededReason ?? undefined}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-3 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          Check in
        </button>
      )}
      {canMarkNoShow && (
        <button
          type="button"
          onClick={() => setDialog("noshow")}
          className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-3 py-1.5 text-xs font-medium"
        >
          Mark no-show
        </button>
      )}
      {checkOut !== null && (
        <button
          type="button"
          onClick={() => setDialog("checkout")}
          className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-3 py-1.5 text-xs font-medium"
        >
          Check out
        </button>
      )}
      {note && <span className="text-xs text-amber-400">{note}</span>}

      {dialog === "checkin" && (
        <ConfirmActionDialog
          eyebrow="Check-in"
          title={`Check in ${guestName} now?`}
          confirmLabel="Check in"
          busyLabel="Checking in…"
          action={async () => {
            const result = await checkInBooking(bookingId);
            if (!result.ok) return result.error;
            // A room that is not clean is a warning, not a block: the guest is in, the desk is told.
            setNote(result.data.warning);
            return null;
          }}
          onDone={() => {
            setDialog(null);
            router.refresh();
          }}
          onBack={() => setDialog(null)}
        >
          <p className="text-sm text-cream/60">If the room has not been cleaned you will be told after.</p>
        </ConfirmActionDialog>
      )}
      {dialog === "checkout" && checkOut !== null && (
        <CheckOutDialog
          bookingId={bookingId}
          guestName={guestName}
          checkOut={checkOut}
          onDone={() => {
            setDialog(null);
            router.refresh();
          }}
          onBack={() => setDialog(null)}
        />
      )}
      {dialog === "noshow" && (
        <ConfirmActionDialog
          eyebrow="No-show"
          title={`Mark ${guestName} as a no-show?`}
          confirmLabel="Mark no-show"
          busyLabel="Saving…"
          action={async () => {
            const result = await markBookingNoShow(bookingId);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setDialog(null);
            router.refresh();
          }}
          onBack={() => setDialog(null)}
        >
          <NoShowExplanation />
        </ConfirmActionDialog>
      )}
    </div>
  );
}
