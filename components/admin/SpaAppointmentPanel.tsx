"use client";

import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { addSpaAppointmentTreatment, billMissingSpaTreatments, removeSpaAppointmentTreatment, updateSpaAppointmentStatus } from "@/lib/spaClient";
import { billSpaAppointment } from "@/lib/spaOrderClient";
import { adminRequest } from "@/lib/adminFetch";
import { orderNumberLabel } from "@/lib/posOrders";
import { sumTreatmentPrices } from "@/lib/spaTreatmentPricing";
import { addMissingLabel, billTreatmentsLabel, canAddMissingToOrder, canRemoveTreatmentFrom, isSpaOverdue, spaEndingBillNote, spaNotStartedNote } from "@/lib/spaAppointmentDisplay";
import { SPA_SECTION } from "@/lib/adminNav";
import { SPA_MENU_TAB } from "@/lib/posMenu";
import type { MenuItem, Order, SpaAppointment, SpaAppointmentStatus } from "@/lib/posTypes";
import { formatDate } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";

// Side panel for one appointment clicked on the grid - same shell as BookingCardPanel.tsx (no
// dimming backdrop, so the grid stays visible while working this appointment; click-outside
// closes). Only BOOKED offers status actions - CANCELLED/NO_SHOW/COMPLETED are end states (see
// SpaAppointmentStatus's own backend description).
//
// The billing door lives here too, not on the grid cell itself - reception is already looking at
// this panel to work the appointment, and it's the one place that knows whether an order is
// already linked. BOOKED or COMPLETED with no orderId offers "Bill treatment" / "Bill N treatments" (opens one via
// lib/spaOrderClient.ts, sending spaAppointmentId explicitly); any status with an orderId offers
// a link to reach it. Not offered for CANCELLED/NO_SHOW with no order - nothing to bill.
//
// Creating the order and adding its treatment line are two separate writes that can't be made
// atomic from here - see billSpaAppointment's own comment. Once the order is created the
// appointment is linked (orderId set), whether or not the line made it on, so `billedOrderId`
// below is set the moment creation succeeds - not only on full success - so this panel switches
// straight to the "Open order" link and can never re-fire handleBill into creating a second order
// for the same appointment while waiting on the parent to refetch.
//
// A linked order that was later cancelled bills nothing (the backend's own missingTreatmentNames
// treats it the same way), so it doesn't close the billing door: the panel reads the linked
// order's status and, when it is CANCELLED, offers "Bill again" - a new order sent with
// spaAppointmentId, which re-points the appointment's link at it (the explicit link always wins,
// see OrderCreateInput.spaAppointmentId). The cancelled order stays reachable for reference.
//
// `current` holds the appointment as of the latest write this panel itself made (treatment add/
// remove, billing) - same overlay reasoning as `billedOrderId`: the grid only reflects a write
// once router.refresh() resolves and the parent re-renders, and this panel doesn't get remounted
// in between (the appointment id is unchanged, just its contents), so it keeps its own view up to
// date locally rather than showing stale treatments/warnings for a moment.
export default function SpaAppointmentPanel({
  appointment,
  treatments: availableTreatments,
  readOnly = false,
  canManage = false,
  onClose,
  onUpdated,
}: {
  appointment: SpaAppointment;
  treatments: MenuItem[];
  // Details only - no add/remove treatment, billing, completing or cancelling (a THERAPIST below
  // CASHIER; the server refuses all of it as well). The linked order isn't fetched either.
  readOnly?: boolean;
  // MANAGER+: may put a wrongly completed or no-show appointment back to booked the same day.
  canManage?: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  useCloseOnBrowserBack(true, onClose); // Back closes the panel instead of leaving the page
  const router = useRouter();
  const [current, setCurrent] = useState(appointment);
  const [cancelReason, setCancelReason] = useState("");
  // Cancelling and a no-show are asked about first, in place: both also settle the bill (see spaEndingBillNote).
  const [ending, setEnding] = useState<"CANCELLED" | "NO_SHOW" | null>(null);
  const [saving, setSaving] = useState(false);
  const [billing, setBilling] = useState(false);
  const [billedOrderId, setBilledOrderId] = useState<string | null>(null);
  const [billError, setBillError] = useState<string | null>(null);
  // The linked order's status/number, read once the panel knows which order that is. null while
  // loading or when it couldn't be read - the plain "Open order" link still works then.
  const [linkedOrder, setLinkedOrder] = useState<Pick<Order, "id" | "status" | "number"> | null>(null);
  // A spa ticket opens on the Spa menu tab and keeps the sidebar on Spa (see the order page).
  const orderHref = (id: string) => `/admin/pos/orders/${id}?section=${SPA_SECTION}&category=${encodeURIComponent(SPA_MENU_TAB)}`;
  const [error, setError] = useState<string | null>(null);
  const [addTreatmentId, setAddTreatmentId] = useState(availableTreatments[0]?.id ?? "");
  const [addingTreatment, setAddingTreatment] = useState(false);
  const [addTreatmentError, setAddTreatmentError] = useState<string | null>(null);
  const [removingTreatmentId, setRemovingTreatmentId] = useState<string | null>(null);
  const [removeTreatmentError, setRemoveTreatmentError] = useState<string | null>(null);
  const [addingMissing, setAddingMissing] = useState(false);
  const [addMissingError, setAddMissingError] = useState<string | null>(null);

  async function setStatus(status: SpaAppointmentStatus, reason?: string) {
    setSaving(true);
    setError(null);
    const result = await updateSpaAppointmentStatus(current.id, { status, cancelReason: reason });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // A paid treatment outlives the appointment: the panel stays to say so. Back to booked stays too - it is worked on next.
    if (status === "BOOKED" || (status !== "COMPLETED" && result.data.paidOrderNumber)) {
      setCurrent(result.data);
      setEnding(null);
      setCancelReason("");
      router.refresh();
      return;
    }
    onUpdated();
  }

  async function handleBill() {
    setBilling(true);
    setBillError(null);
    const result = await billSpaAppointment(current);
    setBilling(false);
    if (!result.ok) {
      setBillError(result.error);
      return;
    }
    setBilledOrderId(result.orderId);
    // Refresh the underlying schedule now, not only on close (onUpdated, below, also closes the
    // panel - too soon to fire here). billedOrderId already covers the gap until this lands, but
    // the appointment prop itself needs the real orderId too: closing this panel without
    // navigating and reopening the same appointment would otherwise mount a fresh instance with
    // no local state and a still-stale `appointment.orderId: null`, offering the bill button
    // again for an appointment that's already linked.
    router.refresh();
    if (!result.itemAdded) {
      // Loud, not silent: the order is real and linked (see class comment), but the ⚠ this
      // mechanism exists to raise would otherwise go quiet on an order that never actually billed
      // anything. Stay on the panel rather than auto-redirecting, so this is the moment reception
      // reads it, not a message that flashes past on the way to the next page.
      const treatmentNames = current.treatments.map((t) => t.treatmentName).join(", ");
      setBillError(`Order opened, but "${treatmentNames}" couldn't be added automatically — open the order and add it by hand.`);
      return;
    }
    router.push(orderHref(result.orderId));
  }

  // The partial-payment top-up: the missing treatments go onto the order the appointment is
  // already linked to, in one action - the order is then closed as usual from its own page.
  async function handleAddMissing() {
    setAddingMissing(true);
    setAddMissingError(null);
    const result = await billMissingSpaTreatments(current.id);
    setAddingMissing(false);
    if (!result.ok) {
      setAddMissingError(result.error);
      return;
    }
    setCurrent(result.data);
    router.refresh();
  }

  async function handleAddTreatment(e: React.FormEvent) {
    e.preventDefault();
    if (!addTreatmentId) return;
    setAddingTreatment(true);
    setAddTreatmentError(null);
    const result = await addSpaAppointmentTreatment(current.id, { treatmentMenuItemId: addTreatmentId });
    setAddingTreatment(false);
    if (!result.ok) {
      setAddTreatmentError(result.error);
      return;
    }
    setCurrent(result.data);
    router.refresh();
  }

  async function handleRemoveTreatment(treatmentId: string) {
    setRemovingTreatmentId(treatmentId);
    setRemoveTreatmentError(null);
    const result = await removeSpaAppointmentTreatment(current.id, treatmentId);
    setRemovingTreatmentId(null);
    if (!result.ok) {
      setRemoveTreatmentError(result.error);
      return;
    }
    setCurrent(result.data);
    router.refresh();
  }

  const isBooked = current.status === "BOOKED";
  const isCompleted = current.status === "COMPLETED";
  const canBill = current.status === "BOOKED" || current.status === "COMPLETED";
  // A just-made bill wins over the appointment prop, which may still name an earlier (cancelled)
  // order until the parent refetches.
  const orderId = billedOrderId ?? current.orderId;
  const linkedOrderCancelled = linkedOrder?.id === orderId && linkedOrder.status === "CANCELLED";

  useEffect(() => {
    if (!orderId || readOnly) return;
    let stale = false;
    adminRequest<Order>(`/orders/${orderId}`, undefined, "Could not load the linked order.").then((result) => {
      if (!stale && result.ok) setLinkedOrder({ id: result.data.id, status: result.data.status, number: result.data.number });
    });
    return () => {
      stale = true;
    };
  }, [orderId, readOnly]);
  // Growing is only offered while BOOKED (a COMPLETED appointment is a record of what happened,
  // not a plan still being negotiated - see the backend CLAUDE.md's Naming section); shrinking
  // (below) stays available through COMPLETED too, to correct an over-count, since it can never
  // collide with anything.
  const canAddTreatment = isBooked && !readOnly;
  // Not once the linked order is paid - see canRemoveTreatmentFrom (the server refuses it too).
  const canRemoveTreatment = !readOnly && (isBooked || isCompleted) && canRemoveTreatmentFrom(linkedOrder?.id === orderId ? linkedOrder.status : null);
  const ended = current.status === "CANCELLED" || current.status === "NO_SHOW";
  const billNote = spaEndingBillNote(current.paidOrderNumber, orderId, linkedOrder?.id === orderId ? linkedOrder : null);
  const notStarted = isBooked ? spaNotStartedNote(current, new Date()) : null;
  const totalCurrentPrice = sumTreatmentPrices(current.treatments.map((t) => t.currentPrice));

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      <div className="absolute inset-0 pointer-events-auto" onClick={onClose} />
      <div
        role="dialog" aria-busy={saving}
        aria-label="Spa appointment"
        className="absolute top-0 right-0 bottom-0 w-full sm:w-[400px] bg-ink2 border-l border-cream/15 shadow-2xl pointer-events-auto overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-cream/10 flex items-center justify-between sticky top-0 bg-ink2 z-10">
          <p className="eyebrow text-sea">
            {current.status}
            {isSpaOverdue(current, new Date()) && <span className="text-amber-400"> · overdue</span>}
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="text-cream/50 hover:text-cream transition-colors text-xl leading-none">
            ×
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!readOnly && isSpaOverdue(current, new Date()) && (
            <p className="text-sm text-amber-400">
              This appointment&rsquo;s time has passed and it&rsquo;s still marked Booked — mark it completed (and bill it) or a no-show.
            </p>
          )}
          <div>
            <h2 className="font-display italic text-2xl mb-1">{current.guestName}</h2>
          </div>

          <div className="space-y-1 text-sm">
            {current.roomUnitLabel && (
              <p>
                <span className="text-cream/40">Room:</span> {current.roomUnitLabel}
              </p>
            )}
            <p>
              <span className="text-cream/40">Table:</span> {current.tableLabel}
            </p>
            <p>
              <span className="text-cream/40">Time:</span> {formatDate(current.date)} · {current.startTime} ({current.durationMinutes} min)
            </p>
            <p>
              <span className="text-cream/40">Therapist:</span> {current.therapistName}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t border-cream/10">
            <p className="eyebrow text-cream/60">Treatments</p>
            <ul className="space-y-1.5">
              {current.treatments.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {t.treatmentName} <span className="text-cream/40">({t.durationMinutes} min)</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-cream/60">{formatBaht(t.currentPrice)}</span>
                    {canRemoveTreatment && current.treatments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTreatment(t.id)}
                        disabled={removingTreatmentId === t.id}
                        className="text-coral/70 hover:text-coral transition-colors text-xs disabled:opacity-50"
                        aria-label={`Remove ${t.treatmentName}`}
                      >
                        {removingTreatmentId === t.id ? "…" : "Remove"}
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {/* A live sum of already-known server prices, for reception's own reference - never
                the number that's actually charged (that's computed fresh, live, when a treatment
                is billed - see lib/spaTreatmentPricing.ts's own comment). */}
            <p className="text-sm text-cream/60 pt-1">
              Estimated total: {formatBaht(totalCurrentPrice)}
            </p>
            {removeTreatmentError && <p className="text-sm text-coral">{removeTreatmentError}</p>}

            {canAddTreatment && availableTreatments.length > 0 && (
              <form onSubmit={handleAddTreatment} className="flex gap-2 pt-1">
                <select
                  aria-label="Treatment to add"
                  value={addTreatmentId}
                  onChange={(e) => setAddTreatmentId(e.target.value)}
                  className="flex-1 bg-ink border border-cream/20 rounded-lg px-2 py-1.5 text-sm"
                >
                  {availableTreatments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.durationMinutes} min) — {formatBaht(t.price)}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={addingTreatment}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-3 py-1.5 text-xs font-medium disabled:opacity-60 shrink-0"
                >
                  {addingTreatment ? "Adding…" : "Add"}
                </button>
              </form>
            )}
            {addTreatmentError && <p className="text-sm text-coral">{addTreatmentError}</p>}
          </div>

          {!readOnly && ended && billNote?.paid && (
            <p role="alert" className="text-sm font-medium text-coral bg-coral/10 border border-coral/50 rounded-lg px-3 py-3">
              {billNote.text}
            </p>
          )}

          {readOnly ? null : orderId && linkedOrderCancelled ? (
            <div className="space-y-2">
              <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
                The linked order {orderNumberLabel(linkedOrder!)} was cancelled — nothing has been charged for this appointment.
              </p>
              {canBill && (
                <button
                  type="button"
                  onClick={handleBill}
                  disabled={billing}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {billing ? "Opening…" : "Bill again"}
                </button>
              )}
              <Link
                href={orderHref(orderId)}
                className="block text-xs text-cream/50 hover:text-coral transition-colors underline underline-offset-4"
              >
                View the cancelled order
              </Link>
              {billError && <p className="text-sm text-coral">{billError}</p>}
            </div>
          ) : orderId ? (
            <div className="space-y-2">
              <Link
                href={orderHref(orderId)}
                className="inline-block text-sm text-sea hover:text-coral transition-colors underline underline-offset-4"
              >
                Open order{linkedOrder?.id === orderId ? ` ${orderNumberLabel(linkedOrder)}` : ""} →
              </Link>
              {billError && <p className="text-sm text-coral">{billError}</p>}
            </div>
          ) : (
            canBill && (
              <div className="space-y-2">
                {current.status === "COMPLETED" && (
                  <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
                    Not yet charged — no POS order has been linked to this appointment.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleBill}
                  disabled={billing}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {billing ? "Opening…" : billTreatmentsLabel(current.treatments.length)}
                </button>
                {billError && <p className="text-sm text-coral">{billError}</p>}
              </div>
            )
          )}

          {!readOnly && current.status === "COMPLETED" && orderId && current.missingTreatmentNames.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-lg px-3 py-2">
                Linked order doesn&apos;t carry: {current.missingTreatmentNames.join(", ")}.
                {linkedOrder?.id === orderId && linkedOrder.status === "PAID" && " It is already paid, so the rest can't be added to it."}
              </p>
              {canAddMissingToOrder(current, linkedOrder?.id === orderId ? linkedOrder.status : null) && (
                <button
                  type="button"
                  onClick={handleAddMissing}
                  disabled={addingMissing}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {addingMissing ? "Adding…" : addMissingLabel(current.missingTreatmentNames.length)}
                </button>
              )}
              {addMissingError && <p className="text-sm text-coral">{addMissingError}</p>}
            </div>
          )}

          {current.status === "CANCELLED" && current.cancelReason && (
            <p className="text-sm text-cream/60">
              <span className="text-cream/40">Cancel reason:</span> {current.cancelReason}
            </p>
          )}

          {error && <p className="text-sm text-coral">{error}</p>}

          {!readOnly && canManage && current.mayReturnToBooked && (
            <div className="space-y-2 pt-2 border-t border-cream/10">
              <p className="text-sm text-cream/60">Marked by mistake? Until the end of today it can be put back, if its time is still free.</p>
              <button
                type="button"
                onClick={() => setStatus("BOOKED")}
                disabled={saving}
                className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {saving ? "…" : "Back to booked"}
              </button>
            </div>
          )}

          {!readOnly && isBooked && !ending && (
            <div className="space-y-2 pt-2 border-t border-cream/10">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStatus("COMPLETED")}
                  disabled={saving || notStarted !== null}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  {saving ? "…" : "Complete"}
                </button>
                <button
                  type="button"
                  onClick={() => setEnding("NO_SHOW")}
                  disabled={saving || notStarted !== null}
                  className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  No-show
                </button>
                <button
                  type="button"
                  onClick={() => setEnding("CANCELLED")}
                  disabled={saving}
                  className="rounded-full border border-coral/50 text-coral hover:bg-coral/10 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
              {notStarted && <p className="text-xs text-cream/50">{notStarted}</p>}
            </div>
          )}

          {!readOnly && isBooked && ending && (
            <div className="space-y-3 pt-2 border-t border-cream/10">
              <p className="text-sm">{ending === "CANCELLED" ? "Cancel this appointment?" : "Mark this appointment as a no-show?"}</p>
              {billNote && (
                <p className={`text-sm rounded-lg px-3 py-2 border ${billNote.paid ? "text-coral bg-coral/10 border-coral/50" : "text-amber-400 bg-amber-400/10 border-amber-400/30"}`}>
                  {billNote.text}
                </p>
              )}
              {ending === "CANCELLED" && (
                <div>
                  <label htmlFor="spa-cancel-reason" className="eyebrow text-cream/60 block mb-1">Cancel reason (optional)</label>
                  <textarea
                    id="spa-cancel-reason"
                    rows={2}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm resize-none"
                  />
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStatus(ending, ending === "CANCELLED" ? cancelReason || undefined : undefined)}
                  disabled={saving}
                  className="flex-1 rounded-full bg-coral hover:bg-coraldeep transition-colors py-2 text-sm font-medium disabled:opacity-50"
                >
                  {saving ? "…" : ending === "CANCELLED" ? "Confirm cancel" : "Confirm no-show"}
                </button>
                <button
                  type="button"
                  onClick={() => setEnding(null)}
                  disabled={saving}
                  className="flex-1 rounded-full border border-cream/25 hover:border-cream/50 transition-colors py-2 text-sm font-medium disabled:opacity-50"
                >
                  Back
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
