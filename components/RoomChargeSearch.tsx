"use client";

import { useEffect, useMemo, useState } from "react";
import { chargeableBooking, fetchStayingGuests } from "@/lib/pos/bookingSearchClient";
import { closeOrder, fetchOrder } from "@/lib/pos/ordersClient";
import { pickRoomChargeSelection, roomChargeList, searchStayingGuests } from "@/lib/pos/roomCharge";
import { currentRoomUnitLabel, roomSegment } from "@/lib/bookingRooms";
import { formatBaht } from "@/lib/money";
import type { Order } from "@/lib/posTypes";
import type { Booking } from "@/lib/types";

// "Charge to room" on the order ticket (OrderTicket.tsx), on both POS surfaces: everybody in the house, by
// room number, narrowed on screen by what is typed - a room number or a name. Loaded once when it opens: a small
// hotel's list is short, and the server's own search knows the name only.
function roomLabel(booking: Booking): string {
  const unit = currentRoomUnitLabel(booking);
  return unit ? `Room ${unit}` : "No room assigned";
}

export default function RoomChargeSearch({
  orderId,
  total,
  onOrderChanged,
  preferredBookingId,
  actor,
  onClose,
  onSettled,
}: {
  orderId: string;
  // The order's total when this opened: shown, and sent as what was confirmed.
  total: string;
  // The order as it is now, after the server refused because it had changed.
  onOrderChanged: (order: Order) => void;
  // The guest the order already belongs to (a spa ticket opened from that guest's appointment) - the
  // list opens with them selected. Without one nobody is selected. See pickRoomChargeSelection.
  preferredBookingId?: string | null;
  // Whoever is currently logged in - shown once a booking is picked, right where Confirm is
  // tapped, so a swapped identity is caught before the charge is recorded, not after. null on the
  // desktop till, which has no such step (see PosAttributedConfirm.tsx for why).
  actor: { name: string; role: string } | null;
  onClose: () => void;
  onSettled: (order: Order) => void;
}) {
  const [query, setQuery] = useState("");
  const [shownTotal, setShownTotal] = useState(total);
  const [staying, setStaying] = useState<Booking[]>([]);
  const [orderGuest, setOrderGuest] = useState<Booking | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searching, setSearching] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setSearching(true);
    setSearchError(null);
    fetchStayingGuests().then(async (result) => {
      const missing = preferredBookingId && result.ok && !result.data.some((b) => b.id === preferredBookingId);
      const own = missing ? await chargeableBooking(preferredBookingId) : null;
      if (!current) return;
      setSearching(false);
      if (!result.ok) {
        setSearchError(result.error);
        return;
      }
      setStaying(result.data);
      setOrderGuest(own);
      setSelectedId((prev) => pickRoomChargeSelection(own ? [own, ...result.data] : result.data, prev, preferredBookingId));
    });
    return () => {
      current = false;
    };
  }, [preferredBookingId, attempt]);

  const bookings = useMemo(
    () => roomChargeList(searchStayingGuests(staying, currentRoomUnitLabel, query), preferredBookingId, orderGuest, query),
    [staying, orderGuest, preferredBookingId, query]
  );

  // Only somebody on screen can be charged: a pick the typed text has hidden is dropped, not remembered.
  function handleQuery(next: string) {
    setQuery(next);
    const shown = roomChargeList(searchStayingGuests(staying, currentRoomUnitLabel, next), preferredBookingId, orderGuest, next);
    setSelectedId((prev) => pickRoomChargeSelection(shown, prev, preferredBookingId));
  }

  async function handleConfirm() {
    if (!selectedId) return;
    setSubmitting(true);
    setSubmitError(null);
    const result = await closeOrder(orderId, { method: "ROOM_CHARGE", bookingId: selectedId, expectedTotal: shownTotal });
    if (!result.ok && result.status === 409) {
      const fresh = await fetchOrder(orderId);
      if (fresh.ok) {
        setShownTotal(fresh.data.total);
        onOrderChanged(fresh.data);
      }
    }
    setSubmitting(false);
    if (!result.ok) {
      setSubmitError(result.error);
      return;
    }
    onSettled(result.data);
  }

  return (
    <div className="bg-ink2 border border-cream/10 rounded-2xl p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="eyebrow text-cream/60">Charge to room</p>
        <p className="font-display italic text-xl text-coral">{formatBaht(shownTotal)}</p>
      </div>
      <input
        type="text"
        value={query}
        onChange={(e) => handleQuery(e.target.value)}
        placeholder="Room number or guest name…"
        aria-label="Room number or guest name"
        autoFocus
        className="w-full bg-ink border border-cream/20 rounded-xl px-4 py-3 text-cream text-base placeholder:text-cream/30 focus:outline-none focus:border-coral"
      />

      {searchError && (
        <p className="text-sm text-coral">
          {searchError}{" "}
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center min-h-11 underline underline-offset-4">
            Try again
          </button>
        </p>
      )}
      {!searchError && searching && <p className="text-sm text-cream/50">Loading guests…</p>}
      {!searchError && !searching && bookings.length === 0 && (
        <p className="text-sm text-cream/50">No guest staying now matches.</p>
      )}

      {!searching && bookings.length > 0 && (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {bookings.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedId(b.id)}
              className={`w-full text-left rounded-xl border px-4 py-3 transition-colors ${
                selectedId === b.id ? "border-coral bg-coral/10" : "border-cream/15 hover:bg-cream/5 active:bg-cream/5"
              }`}
            >
              {/* The room number is what tells two guests apart - several share a room type. */}
              <p className="text-cream text-sm">
                <span className="font-medium">{roomLabel(b)}</span> · {b.guestName}
              </p>
              <p className="text-cream/50 text-xs">{roomSegment(b)?.room.name ?? b.room.name}</p>
            </button>
          ))}
        </div>
      )}

      {selectedId && actor && (
        <div className="bg-ink border border-coral/30 rounded-xl px-4 py-3">
          <p className="eyebrow text-coral/80 mb-1">Will be recorded as</p>
          <p className="text-cream text-base font-medium break-words">{actor.name}</p>
          <p className="text-xs text-cream/50">{actor.role}</p>
        </div>
      )}

      {!searching && bookings.length > 0 && !selectedId && <p className="text-sm text-cream/50">Tap a guest to charge their room.</p>}
      {submitError && <p className="text-sm text-coral">{submitError}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleConfirm}
          // Not while the list is being re-read either: the pick must be one that is on screen.
          disabled={!selectedId || searching || submitting}
          className="flex-1 rounded-xl bg-coral hover:bg-coraldeep active:bg-coraldeep transition-colors py-3 text-sm font-medium disabled:opacity-60"
        >
          {submitting ? "Charging…" : "Confirm"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-xl border border-cream/25 hover:border-cream/50 active:border-cream/50 transition-colors py-3 text-sm font-medium"
        >
          Back
        </button>
      </div>
    </div>
  );
}
