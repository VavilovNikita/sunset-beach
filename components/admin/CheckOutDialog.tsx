"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { checkOutBooking, previewCheckOut } from "@/lib/bookingOccupancyClient";
import { formatDate } from "@/lib/formatDate";
import type { CheckOutInput, CheckOutPreview, CheckOutResult } from "@/lib/types";
import { formatBaht } from "@/lib/money";
import { orderNumberLabel } from "@/lib/posOrders";
import { checkOutAmounts } from "@/lib/checkOutAmounts";

const baht = (value: string | number) => `${formatBaht(value)}`;

type Charge = "stayed" | "full";

// The one check-out confirmation, used by the booking page, the Today board and the property map.
// Check-out used to be a single button with no confirmation that left the original dates standing,
// so a guest who left early kept the room sold, the nights in the night audit and the full price
// in lifetime value. For an early departure (the backend's preview decides what counts) this offers
// to end the stay today - the server shortens it through the ordinary schedule change - and makes
// the desk choose, every time, whether the released nights are still charged (kept as an
// early-departure charge) or not. Every amount shown comes from the server's preview.
export default function CheckOutDialog({
  bookingId,
  guestName,
  checkOut,
  onDone,
  onBack,
}: {
  bookingId: string;
  guestName: string;
  checkOut: string;
  onDone: (result: CheckOutResult) => void;
  onBack: () => void;
}) {
  const [preview, setPreview] = useState<CheckOutPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shorten, setShorten] = useState(true);
  const [charge, setCharge] = useState<Charge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    previewCheckOut(bookingId).then((result) => {
      if (cancelled) return;
      if (result.ok) setPreview(result.data);
      else setLoadError(result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  const canShorten = preview !== null && preview.early && preview.shortenable;
  const shortening = canShorten && shorten;
  const needsChoice = shortening && charge === null;
  // Follows the choice live: "nights stayed only" drops the released nights from what's owed;
  // "full stay" (or not shortening, or not choosing yet) is today's balance. Both from the server.
  const balanceDue = preview && shortening && charge === "stayed" ? preview.shortenedOutstandingBalance : preview?.outstandingBalance;
  const owes = Number(balanceDue) > 0;
  const openOrders = preview?.openOrders ?? [];
  // An overstaying guest: what is owed now (the Today board's figure) and what will be after leaving, both said.
  const amounts = preview ? checkOutAmounts(preview) : null;

  async function handleConfirm() {
    if (!preview) return;
    if (needsChoice) {
      setError("Choose what the guest pays for the room.");
      return;
    }
    setBusy(true);
    setError(null);
    const input: CheckOutInput | undefined = shortening ? { shortenStay: true, chargeUnusedNights: charge === "full" } : undefined;
    const result = await checkOutBooking(bookingId, input);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <ConfirmDialog
      eyebrow="Check out"
      title={`Check ${guestName} out now?`}
      confirmLabel={needsChoice ? "Choose what to charge" : owes || openOrders.length > 0 ? "Check out anyway" : "Check out"}
      busyLabel="Checking out…"
      busy={busy || (preview === null && loadError === null)}
      error={error ?? loadError}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      {preview && (
        <div className="space-y-3 text-sm text-cream/80">
          {amounts && (
            <div className="rounded-lg border border-cream/15 p-3 space-y-1">
              <p>{amounts.owedNow}</p>
              <p className={owes ? "text-coral font-medium" : ""}>{amounts.afterCheckOut}</p>
            </div>
          )}
          {owes ? (
            <div className="rounded-lg border border-coral/40 bg-coral/10 p-3 space-y-1">
              {!amounts && (
                <p>
                  Balance due now: <span className="text-coral font-medium">{baht(balanceDue!)}</span>
                </p>
              )}
              <p className="text-cream/70">
                Checking out doesn&rsquo;t collect it. The amount stays on the booking as a debt (the night audit lists it) - take the
                payment first, or check out anyway.
              </p>
              <Link
                href={`/admin/bookings/${bookingId}#folio`}
                onClick={(e) => {
                  // Already on the booking page: close the dialog and show the payment form below it.
                  const folio = document.getElementById("folio");
                  if (!folio) return;
                  e.preventDefault();
                  onBack();
                  // After the closing dialog has given its history entry back, which restores the old scroll position.
                  setTimeout(() => folio.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
                }}
                className="inline-block underline underline-offset-2 text-sea hover:text-coral"
              >
                Take payment
              </Link>
            </div>
          ) : (
            !amounts && <p className="text-cream/60">{openOrders.length > 0 ? "Nothing else is owed right now." : "Nothing is owed right now."}</p>
          )}

          {openOrders.length > 0 && (
            <div className="rounded-lg border border-coral/40 bg-coral/10 p-3 space-y-1">
              <p className="text-coral font-medium">{openOrders.length === 1 ? "An order is" : `${openOrders.length} orders are`} not on the bill yet</p>
              <ul>
                {openOrders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/pos/orders/${o.id}`} className="underline underline-offset-2 hover:text-coral">
                      Order {orderNumberLabel(o)}
                    </Link>{" "}
                    · {baht(o.total)}
                  </li>
                ))}
              </ul>
              <p className="text-cream/70">
                It is not in the balance above. Charge it to the room or take the payment first: after check-out it can&rsquo;t be charged to
                the room.
              </p>
            </div>
          )}

          {preview.early && !preview.shortenable && (
            <p className="text-amber-400">
              They were booked until {formatDate(checkOut)}, but the stay can&rsquo;t be shortened from here: {preview.reason} The
              dates and price will stay as they are.
            </p>
          )}

          {canShorten && (
            <div className="space-y-2 rounded-lg border border-cream/15 p-3">
              <p>
                Booked until {formatDate(checkOut)} — leaving {preview.nightsReleased} night{preview.nightsReleased === 1 ? "" : "s"}{" "}
                early.
              </p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={shorten} onChange={(e) => setShorten(e.target.checked)} />
                <span>
                  End the stay on {formatDate(preview.shortenedCheckOut!)} and release the room from then (calendar, availability and
                  night audit follow).
                </span>
              </label>
              {shorten && (
                <fieldset className="space-y-2 pl-6">
                  <legend className="text-cream/60 mb-1">What does the guest pay for the room?</legend>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="radio" name="charge" className="mt-1" checked={charge === "stayed"} onChange={() => setCharge("stayed")} />
                    <span>
                      Only the nights stayed — room {baht(preview.shortenedRoomTotal)}{" "}
                      <span className="text-cream/50">(drops {baht(preview.unusedNightsAmount)})</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="radio" name="charge" className="mt-1" checked={charge === "full"} onChange={() => setCharge("full")} />
                    <span>
                      The full booking — room stays {baht(preview.currentRoomTotal)}{" "}
                      <span className="text-cream/50">({baht(preview.unusedNightsAmount)} as an early-departure charge)</span>
                    </span>
                  </label>
                </fieldset>
              )}
              {!shorten && (
                <p className="text-amber-400 pl-6">
                  The room stays booked and charged until {formatDate(checkOut)}, so nobody else can have it. After check-out only a
                  manager can release it.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
