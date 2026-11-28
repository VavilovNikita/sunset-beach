// "Relocate" as a link target: a form that cannot do what was asked because another guest has the room (the server's
// sentence on a schedule quote, `relocateFirst`) points at moving this booking. A relocation form already on screen for
// that booking opens in place; anywhere else the link leads to the booking page, which opens it on arrival.
export const RELOCATE_EVENT = "sunset:relocate-stay";
export const RELOCATE_HASH = "relocate";

export function relocateHref(bookingId: string): string {
  return `/admin/bookings/${bookingId}#${RELOCATE_HASH}`;
}

/** Asks an open relocation form of this booking to show itself. False when there is none: follow the link instead. */
export function openRelocationOnScreen(bookingId: string, target: EventTarget): boolean {
  const request = new CustomEvent<string>(RELOCATE_EVENT, { detail: bookingId, cancelable: true });
  return !target.dispatchEvent(request);
}
