// "Move this guest first" as a link target: a form that cannot extend a stay because another guest has the room says
// what to do (the server's sentence on a schedule quote) and flags which - relocate the booking (`relocateFirst`) or
// change its room unit (`roomUnitFirst`). The choice is the server's. A form of that kind already on screen for the
// booking shows itself in place; anywhere else the link leads to the booking page, which opens it on arrival.
import type { BookingScheduleQuote } from "@/lib/types";

export type MoveFirstTarget = "relocate" | "room-unit";

export const MOVE_FIRST: Record<MoveFirstTarget, { event: string; hash: string; linkText: string }> = {
  relocate: { event: "sunset:relocate-stay", hash: "relocate", linkText: "Relocate this guest" },
  "room-unit": { event: "sunset:change-room-unit", hash: "room-unit", linkText: "Change the room unit" },
};

/** The link a refused quote comes with, null when the server flagged none (ask a manager, or any other refusal). */
export function moveFirstTarget(quote: Pick<BookingScheduleQuote, "relocateFirst" | "roomUnitFirst">): MoveFirstTarget | null {
  if (quote.relocateFirst) return "relocate";
  return quote.roomUnitFirst ? "room-unit" : null;
}

export function moveFirstHref(bookingId: string, target: MoveFirstTarget): string {
  return `/admin/bookings/${bookingId}#${MOVE_FIRST[target].hash}`;
}

/** Asks an open form of this booking to show itself. False when there is none: follow the link instead. */
export function openMoveFormOnScreen(bookingId: string, target: MoveFirstTarget, on: EventTarget): boolean {
  const request = new CustomEvent<string>(MOVE_FIRST[target].event, { detail: bookingId, cancelable: true });
  return !on.dispatchEvent(request);
}

/**
 * The form's side: `show` runs when a link asks for this booking's form, and once on arrival when the address already
 * points at it. Returns the clean-up.
 */
export function listenForMoveFirst(bookingId: string, target: MoveFirstTarget, show: () => void): () => void {
  const { event, hash } = MOVE_FIRST[target];
  function onRequest(e: Event) {
    if ((e as CustomEvent<string>).detail !== bookingId) return;
    e.preventDefault();
    show();
  }
  if (window.location.hash === `#${hash}`) show();
  window.addEventListener(event, onRequest);
  return () => window.removeEventListener(event, onRequest);
}
