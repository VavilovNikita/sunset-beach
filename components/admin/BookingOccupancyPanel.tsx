"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import CheckInDialog from "@/components/admin/CheckInDialog";
import AssignSegmentRoom from "@/components/admin/AssignSegmentRoom";
import CheckOutDialog from "@/components/admin/CheckOutDialog";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import NoShowExplanation from "@/components/admin/NoShowExplanation";
import ReleaseNightsDialog from "@/components/admin/ReleaseNightsDialog";
import { checkInBooking, markBookingNoShow, recordStay, undoBookingNoShow, undoOccupancy } from "@/lib/bookingOccupancyClient";
import ExtendStayButton from "@/components/admin/ExtendStayButton";
import { overstayText, roomPaidButOwesLine } from "@/lib/bookingStatusLabel";
import { hotelDateKey } from "@/lib/hotelDate";
import { overdueDaysFor, overdueLabel } from "@/lib/overstay";
import { currentRoomUnit } from "@/lib/bookingRooms";
import { roomOccupantWarning } from "@/lib/roomOccupant";
import RoomStillHeldLine from "@/components/admin/RoomStillHeldLine";
import Link from "next/link";
import type { Booking } from "@/lib/types";
import { formatDate } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";

const OCCUPANCY_LABELS: Record<Booking["occupancyStatus"], string> = {
  EXPECTED: "Expected",
  CHECKED_IN: "Checked in",
  CHECKED_OUT: "Checked out",
  NO_SHOW: "No-show",
};

// Check-in / no-show / check-out on the booking itself - the same three POST /bookings/{id}/...
// calls the Today board makes, offered here because the night audit sends the desk to this page
// to resolve a missed arrival or departure, and the Today board only lists today's arrivals. So
// a guest who arrived a day late, one who never came, and one who should have left days ago (the
// backend's OverstayRule) all have a working path from here. Nothing here moves dates or money:
// a no-show stays a label (cancel or shorten the booking separately to release nights), and an
// overdue guest who is really still staying gets their stay extended with the schedule form
// below, which prices the extra nights. Check-out goes through CheckOutDialog, which is where an
// early departure can shorten the stay.
//
// balanceDue is the folio's own figure (null when the folio didn't load), shown for as long as it
// is above zero - not a one-off message after check-out, which used to vanish after a partial
// payment while money was still owed.
export default function BookingOccupancyPanel({
  booking,
  balanceDue,
  overstayNights = null,
  overstayIncludesTonight = false,
  overstayTotal = null,
  canUndo = false,
}: {
  booking: Booking;
  balanceDue: string | null;
  // The folio's Overstay line (the server's count and price of the nights past check-out); null when the folio did not load.
  overstayNights?: number | null;
  overstayIncludesTonight?: boolean;
  overstayTotal?: string | null;
  // MANAGER+: a check-in or check-out made by mistake can be undone the same day, a stay nobody checked in recorded
  // afterwards, and the nights a departed guest still holds released.
  canUndo?: boolean;
}) {
  const router = useRouter();
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [markingNoShow, setMarkingNoShow] = useState(false);
  const [undoing, setUndoing] = useState<"CHECK_IN" | "CHECK_OUT" | null>(null);
  const [undoingNoShow, setUndoingNoShow] = useState(false);
  const [recordingStay, setRecordingStay] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "warning" | "error" } | null>(null);

  const today = hotelDateKey(new Date());
  const cancelled = booking.status === "CANCELLED";
  const arrivalDue = booking.checkIn <= today;
  const occupancy = booking.occupancyStatus;
  const overdue = overdueLabel(overdueDaysFor(booking, today));

  async function run(action: () => Promise<{ ok: true; warning: string | null } | { ok: false; error: string }>) {
    setBusy(true);
    setMessage(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: result.error, tone: "error" });
      return;
    }
    if (result.warning) setMessage({ text: result.warning, tone: "warning" });
    router.refresh();
  }

  // A room that isn't clean, or that another guest is still in, is asked about first (CheckInDialog).
  function handleCheckIn() {
    if (roomDirty || occupant) {
      setCheckingIn(true);
      return;
    }
    return run(async () => {
      const result = await checkInBooking(booking.id);
      return result.ok ? { ok: true, warning: result.data.warning } : result;
    });
  }

  // The server's: a stay that is over is not checked into until its dates are changed.
  const checkInClosed = booking.checkInClosedReason ?? null;
  const canCheckIn = !cancelled && arrivalDue && !checkInClosed && (occupancy === "EXPECTED" || occupancy === "NO_SHOW");
  const canMarkNoShow = !cancelled && arrivalDue && occupancy === "EXPECTED";
  // Whoever may mark it may take it back, while the guest can still come (the server's rule).
  const canUndoNoShow = !cancelled && occupancy === "NO_SHOW" && !checkInClosed;
  const canCheckOut = occupancy === "CHECKED_IN";
  const canRecordStay = canUndo && !cancelled && checkInClosed !== null;
  const held = booking.heldNights ?? null;
  const undo = canUndo ? (booking.occupancyUndo ?? null) : null;
  // The server's: tonight's part of the stay has no room (not the booking's `roomUnit`, which is the last part's).
  const roomNeeded = booking.checkInRoomNeeded ?? null;
  const needsRoom = roomNeeded !== null;
  const pending = booking.pendingRoomMove ?? null;
  const roomUnit = currentRoomUnit(booking);
  const roomDirty = roomUnit?.housekeepingStatus === "DIRTY";
  // The server's: check-in would answer 409 until this guest is checked out or the arrival is moved.
  const occupant = canCheckIn ? (booking.roomOccupant ?? null) : null;
  const owed = balanceDue !== null && Number(balanceDue) > 0;
  const roomPaidLine = roomPaidButOwesLine(booking.status, booking.settlement, balanceDue);

  // A cancelled booking nobody arrived for has no stay to act on: "Expected" next to "Cancelled" only confuses. (An old
  // cancelled booking whose guest did check in keeps the panel - that guest still has to be checked out.)
  if (cancelled && occupancy === "EXPECTED") return null;

  return (
    <div className="bg-ink2/40 border border-cream/10 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow text-cream/50">Stay</p>
        <span className="text-sm text-cream/80">{OCCUPANCY_LABELS[occupancy]}</span>
      </div>

      {roomPaidLine && <p className="text-sm text-amber-400">{roomPaidLine}</p>}
      {owed && booking.owes === true && !roomPaidLine && (
        <p className="text-sm text-coral">
          Balance due: {formatBaht(balanceDue)} — collect it in the folio below.
        </p>
      )}
      {/* A stay that has not started owes nothing yet (the server's `owes`): money still to collect, said neutrally, not in red. */}
      {owed && booking.owes !== true && (
        <p className="text-sm text-cream/70">To pay at check-in {formatBaht(balanceDue)}</p>
      )}

      {overdue && (
        <div className="rounded-lg border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral space-y-1">
          <p className="font-medium">
            {overstayNights && overstayNights > 0
              ? overstayText(overstayNights, overstayIncludesTonight, overstayTotal)
              : "Overstaying"}
          </p>
          <p>
            Was due out on {formatDate(booking.checkOut)} and is still checked in, so the room is held for them tonight. Every night past
            check-out is charged at the room price. Check them out if they&rsquo;ve left, or extend the stay if they&rsquo;re still here (the
            extended nights become ordinary nights of the booking).
          </p>
          <ExtendStayButton />
        </div>
      )}
      {occupancy === "EXPECTED" && arrivalDue && !cancelled && !checkInClosed && booking.checkIn < today && (
        <p className="text-sm text-amber-400">Was due to arrive on {formatDate(booking.checkIn)}. Check them in, or mark a no-show.</p>
      )}
      {checkInClosed && (
        <p className="text-sm text-amber-400">
          {checkInClosed}{" "}
          <a href="#stay-dates" className="underline underline-offset-2">
            Change the dates
          </a>
          {canRecordStay
            ? " If the guest was here and nobody pressed Check in, press Guest did stay."
            : " If the guest was here and nobody pressed Check in, a manager can record the stay."}
        </p>
      )}
      {held && (
        <p className="text-sm text-amber-400">
          The guest has left, but the room is still booked for {held.nights} more {held.nights === 1 ? "night" : "nights"}, until{" "}
          {formatDate(held.to)}.{!canUndo && " A manager can release it."}
        </p>
      )}

      {pending && (
        // The target of "Choose the room" on Today and the property map.
        <div id="choose-room" className="scroll-mt-6 space-y-1.5">
          <AssignSegmentRoom bookingId={booking.id} needed={pending} onAssigned={() => router.refresh()} />
          {pending.stayingInRoom && <p className="text-xs text-cream/60">Until then the guest is still in room {pending.stayingInRoom}.</p>}
        </div>
      )}

      {booking.roomStillHeld && <RoomStillHeldLine held={booking.roomStillHeld} size="text-sm" />}

      {occupant && (
        <p className={`text-sm ${occupant.overdueDays > 0 ? "text-coral" : "text-amber-400"}`}>
          {roomOccupantWarning(occupant, roomUnit?.label ?? null)}{" "}
          <Link href={`/admin/bookings/${occupant.bookingId}`} className="underline underline-offset-2">
            Open their booking
          </Link>
        </p>
      )}

      {(canCheckIn || canMarkNoShow || canUndoNoShow || canCheckOut || canRecordStay || (held && canUndo) || undo) && (
        <div className="flex flex-wrap gap-2">
          {canCheckIn && (
            <button
              type="button"
              onClick={handleCheckIn}
              disabled={busy || needsRoom}
              title={roomNeeded?.reason}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Check in
            </button>
          )}
          {canMarkNoShow && (
            <button
              type="button"
              onClick={() => setMarkingNoShow(true)}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Mark no-show
            </button>
          )}
          {canUndoNoShow && (
            <button
              type="button"
              onClick={() => setUndoingNoShow(true)}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Undo no-show
            </button>
          )}
          {canCheckOut && (
            <button
              type="button"
              onClick={() => setCheckingOut(true)}
              disabled={busy}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Check out
            </button>
          )}
          {canRecordStay && (
            <button
              type="button"
              onClick={() => setRecordingStay(true)}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Guest did stay
            </button>
          )}
          {held && canUndo && (
            <button
              type="button"
              onClick={() => setReleasing(true)}
              disabled={busy}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Release the nights
            </button>
          )}
          {undo && (
            <button
              type="button"
              onClick={() => setUndoing(undo)}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              {undo === "CHECK_IN" ? "Undo check-in" : "Undo check-out"}
            </button>
          )}
        </div>
      )}
      {canCheckIn && roomNeeded && <AssignSegmentRoom bookingId={booking.id} needed={roomNeeded} onAssigned={() => router.refresh()} />}

      {message && <p className={`text-xs ${message.tone === "error" ? "text-coral" : "text-amber-400"}`}>{message.text}</p>}

      {checkingIn && (
        <CheckInDialog
          bookingId={booking.id}
          guestName={booking.guestName}
          roomLabel={roomUnit?.label ?? null}
          roomDirty={roomDirty}
          occupant={occupant}
          onBack={() => {
            setCheckingIn(false);
            // The page may be behind what the server just said in the dialog.
            if (occupant) router.refresh();
          }}
          onDone={() => {
            setCheckingIn(false);
            router.refresh();
          }}
        />
      )}
      {markingNoShow && (
        <ConfirmActionDialog
          eyebrow="No-show"
          title={`Mark ${booking.guestName} as a no-show?`}
          confirmLabel="Mark no-show"
          busyLabel="Saving…"
          action={async () => {
            const result = await markBookingNoShow(booking.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setMarkingNoShow(false);
            router.refresh();
          }}
          onBack={() => setMarkingNoShow(false)}
        >
          <NoShowExplanation />
        </ConfirmActionDialog>
      )}
      {undoingNoShow && (
        <ConfirmActionDialog
          eyebrow="Undo no-show"
          title={`Expect ${booking.guestName} again?`}
          confirmLabel="Undo no-show"
          busyLabel="Undoing…"
          action={async () => {
            const result = await undoBookingNoShow(booking.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setUndoingNoShow(false);
            router.refresh();
          }}
          onBack={() => setUndoingNoShow(false)}
        >
          <p className="text-sm text-cream/60">The booking goes back to Expected and the room is owed again.</p>
        </ConfirmActionDialog>
      )}
      {recordingStay && (
        <ConfirmActionDialog
          eyebrow="Record the stay"
          title={`${booking.guestName} did stay?`}
          confirmLabel="Record the stay"
          busyLabel="Saving…"
          action={async () => {
            const result = await recordStay(booking.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setRecordingStay(false);
            router.refresh();
          }}
          onBack={() => setRecordingStay(false)}
        >
          <p className="text-sm text-cream/60">
            The booking becomes Checked out for {formatDate(booking.checkIn)} to {formatDate(booking.checkOut)}, and the room is owed, so the
            payment can be recorded. If the guest stayed on other dates, change the dates first. This can&rsquo;t be undone.
          </p>
        </ConfirmActionDialog>
      )}
      {releasing && held && (
        <ReleaseNightsDialog
          bookingId={booking.id}
          guestName={booking.guestName}
          held={held}
          onBack={() => setReleasing(false)}
          onDone={() => {
            setReleasing(false);
            router.refresh();
          }}
        />
      )}
      {undoing && (
        <ConfirmActionDialog
          eyebrow={undoing === "CHECK_IN" ? "Undo check-in" : "Undo check-out"}
          title={undoing === "CHECK_IN" ? `${booking.guestName} did not check in?` : `${booking.guestName} has not left?`}
          confirmLabel={undoing === "CHECK_IN" ? "Undo check-in" : "Undo check-out"}
          busyLabel="Undoing…"
          action={async () => {
            const result = await undoOccupancy(booking.id, undoing);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setUndoing(null);
            router.refresh();
          }}
          onBack={() => setUndoing(null)}
        >
          <p className="text-sm text-cream/60">
            {undoing === "CHECK_IN"
              ? "The booking goes back to Expected. Anything already charged to it stays."
              : "The guest is checked in again, with the dates and price from before the check-out. Spa and gym bookings cancelled by the check-out don’t come back, and the room stays marked dirty."}
          </p>
        </ConfirmActionDialog>
      )}
      {checkingOut && (
        <CheckOutDialog
          bookingId={booking.id}
          guestName={booking.guestName}
          checkOut={booking.checkOut}
          onBack={() => setCheckingOut(false)}
          onDone={() => {
            setCheckingOut(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
