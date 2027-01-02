"use client";

import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import { useState } from "react";
import Link from "next/link";
import CheckInDialog from "@/components/admin/CheckInDialog";
import CheckOutDialog from "@/components/admin/CheckOutDialog";
import { checkInBooking } from "@/lib/bookingOccupancyClient";
import { overdueLabel } from "@/lib/overstay";
import { updateRoomUnitHousekeeping } from "@/lib/roomUnitHousekeepingClient";
import type { PropertyMapUnit } from "@/lib/types";
import { formatDate } from "@/lib/formatDate";
import { roomOccupantWarning } from "@/lib/roomOccupant";
import RoomStillHeldLine from "@/components/admin/RoomStillHeldLine";
import { todayMoney } from "@/lib/todayBoard";

// Side panel for a single room clicked on the property map - same shell as BookingCardPanel.tsx
// (no dimming backdrop, so the plan stays visible while working this room; click-outside closes).
// Unlike BookingCardPanel this doesn't refetch its own data - the parent already has the full
// PropertyMapUnit from GET /property-map, so this just acts on it and asks the parent to refresh
// once an action lands (onSaved), the same way the rest of the map re-syncs after a drag save.
export default function PropertyMapUnitPanel({
  unit,
  onClose,
  onSaved,
}: {
  unit: PropertyMapUnit;
  onClose: () => void;
  onSaved: () => void;
}) {
  useCloseOnBrowserBack(true, onClose); // Back closes the panel instead of leaving the page
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);

  const booking = unit.currentBooking;
  const isCheckedIn = booking?.occupancyStatus === "CHECKED_IN";
  const isExpectedToday = booking?.occupancyStatus === "EXPECTED";
  const money = booking ? todayMoney(booking.owes, booking.outstandingBalance) : null;

  // A room that isn't clean is asked about first (CheckInDialog); a clean one is checked in at once.
  async function handleCheckIn() {
    if (!booking) return;
    if (unit.housekeepingStatus === "DIRTY") {
      setCheckingIn(true);
      return;
    }
    setBusy(true);
    setError(null);
    setWarning(null);
    const result = await checkInBooking(booking.bookingId);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // The map refreshes at once either way; an unexpected warning stays visible in the panel.
    if (result.data.warning) setWarning(result.data.warning);
    onSaved();
  }

  // The balance owed was shown in the dialog before the check-out, so nothing is held back here:
  // the map and this panel refresh at once.
  function handleCheckedOut() {
    setCheckingOut(false);
    setError(null);
    setWarning(null);
    onSaved();
  }

  async function handleToggleHousekeeping() {
    setBusy(true);
    setError(null);
    const result = await updateRoomUnitHousekeeping(unit.roomUnitId, unit.housekeepingStatus === "DIRTY" ? "CLEAN" : "DIRTY");
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      <div className="absolute inset-0 pointer-events-auto" onClick={onClose} />
      <div
        role="dialog" aria-busy={busy}
        aria-label={`Room ${unit.unitLabel}`}
        className="absolute top-0 right-0 bottom-0 w-full sm:w-[400px] bg-ink2 border-l border-cream/15 shadow-2xl pointer-events-auto overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-cream/10 flex items-center justify-between sticky top-0 bg-ink2 z-10">
          <p className="eyebrow text-sea">{unit.roomName}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="text-cream/50 hover:text-cream transition-colors text-xl leading-none">
            ×
          </button>
        </div>

        <div className="p-5 space-y-6">
          <div>
            <h2 className="font-display italic text-2xl mb-1">{unit.unitLabel}</h2>
            {!unit.isActive && <p className="text-sm text-cream/40">Deactivated — not part of current inventory.</p>}
          </div>

          {unit.activeBlock && (
            <div className="bg-coral/10 border border-coral/30 rounded-lg px-3 py-2 text-sm">
              <p className="text-coral font-medium">Blocked today</p>
              <p className="text-cream/60 mt-1">{unit.activeBlock.reason}</p>
              <p className="text-cream/40 text-xs mt-1">
                {formatDate(unit.activeBlock.fromDate)} – {formatDate(unit.activeBlock.toDate)}
              </p>
            </div>
          )}

          {unit.openMaintenanceTask && (
            <div
              className={`rounded-lg px-3 py-2 text-sm border ${
                unit.openMaintenanceTask.blockExpired ? "bg-coral/10 border-coral/30" : "bg-ink2/60 border-cream/15"
              }`}
            >
              <p className={unit.openMaintenanceTask.blockExpired ? "text-coral font-medium" : "text-cream/70 font-medium"}>
                {unit.openMaintenanceTask.blockExpired ? "Back on sale but still broken" : "Open maintenance task"}
              </p>
              <p className="text-cream/60 mt-1">{unit.openMaintenanceTask.description}</p>
              <Link
                href="/admin/maintenance"
                className="inline-block mt-1 text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
              >
                Open in Maintenance
              </Link>
            </div>
          )}

          {booking ? (
            <div className="space-y-2 text-sm">
              <p>
                <span className="text-cream/40">Guest:</span> {booking.guestName}
              </p>
              <p>
                <span className="text-cream/40">Departing:</span> {formatDate(booking.checkOut)}
              </p>
              {overdueLabel(booking.overdueDays) && (
                <p className="text-coral">
                  {overdueLabel(booking.overdueDays)} — still checked in. Check the guest out, or extend the stay from the
                  booking.
                </p>
              )}
              {money && (
                <p className={money.owed ? "text-coral" : "text-cream/70"}>
                  {money.text}
                  {money.owed && isCheckedIn ? " — collect before checkout" : ""}
                </p>
              )}
              <Link
                href={`/admin/bookings/${booking.bookingId}`}
                className="inline-block text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
              >
                Open booking
              </Link>
            </div>
          ) : unit.heldTonight ? (
            <div className="space-y-2 text-sm">
              <p className="text-amber-400">{unit.heldTonight.message}</p>
              <Link
                href={`/admin/bookings/${unit.heldTonight.bookingId}`}
                className="inline-block text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
              >
                Open booking
              </Link>
            </div>
          ) : (
            <p className="text-sm text-cream/40">Vacant — no guest today.</p>
          )}

          <div>
            <p className="eyebrow text-cream/50 mb-1">Housekeeping</p>
            <p className="text-sm text-cream/70">{unit.housekeepingStatus === "DIRTY" ? "Not clean" : "Clean"}</p>
          </div>

          {booking?.pendingRoomMove && (
            <p className="text-sm text-amber-400">
              {booking.pendingRoomMove.reason} ·{" "}
              <Link href={`/admin/bookings/${booking.bookingId}#choose-room`} className="underline underline-offset-2">
                Choose the room
              </Link>
            </p>
          )}

          {booking?.roomStillHeld && <RoomStillHeldLine held={booking.roomStillHeld} size="text-sm" />}

          {unit.waitingArrival && booking && isCheckedIn && (
            <p className={`text-sm ${(booking.overdueDays ?? 0) > 0 ? "text-coral" : "text-amber-400"}`}>
              {unit.waitingArrival.guestName} arrives today.{" "}
              {roomOccupantWarning(
                { guestName: booking.guestName, overdueDays: booking.overdueDays ?? 0, awaitingRoom: Boolean(booking.pendingRoomMove) },
                unit.unitLabel
              )}{" "}
              <Link href={`/admin/bookings/${unit.waitingArrival.bookingId}`} className="underline underline-offset-2">
                Open the arrival
              </Link>
            </p>
          )}

          {warning && <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">{warning}</p>}
          {error && <p className="text-sm text-coral">{error}</p>}

          {/* Check-in/check-out/housekeeping are all CASHIER+ on the backend, the same floor as
              viewing this screen at all - no extra gate needed here (contrast with the drag
              editor and image upload, which stay MANAGER+ in the parent view). */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-cream/10">
            {isExpectedToday && (
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={busy}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {busy ? "…" : "Check in"}
              </button>
            )}
            {isCheckedIn && (
              <button
                type="button"
                onClick={() => setCheckingOut(true)}
                disabled={busy}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {busy ? "…" : "Check out"}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleHousekeeping}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Mark {unit.housekeepingStatus === "DIRTY" ? "clean" : "dirty"}
            </button>
          </div>
        </div>
      </div>
      {checkingIn && booking && (
        <CheckInDialog
          bookingId={booking.bookingId}
          guestName={booking.guestName}
          roomLabel={unit.unitLabel}
          onBack={() => setCheckingIn(false)}
          onDone={() => {
            setCheckingIn(false);
            setError(null);
            setWarning(null);
            onSaved();
          }}
        />
      )}
      {checkingOut && booking && (
        <CheckOutDialog
          bookingId={booking.bookingId}
          guestName={booking.guestName}
          checkOut={booking.checkOut}
          onBack={() => setCheckingOut(false)}
          onDone={handleCheckedOut}
        />
      )}
    </div>
  );
}
