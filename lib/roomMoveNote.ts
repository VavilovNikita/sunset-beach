// A change of room made through a room picker can come back as a move from today (the server's rule for a guest in
// the house with nights already slept): the response then carries `roomMoveNote`, a finished sentence. Every picker
// goes through the two client calls that announce it here, and one notice on the admin layout shows it - the picker
// itself is usually gone once the screen refreshes.

export const ROOM_MOVE_NOTE_EVENT = "sunset:room-move-note";

/** Passes the server's sentence on, if the response carried one. */
export function announceRoomMove(
  note: string | undefined,
  target: EventTarget | undefined = typeof window === "undefined" ? undefined : window
): void {
  if (!note || !target) return;
  target.dispatchEvent(new CustomEvent<string>(ROOM_MOVE_NOTE_EVENT, { detail: note }));
}

/** The notice's side. Returns the clean-up. */
export function listenForRoomMove(show: (note: string) => void, target: EventTarget = window): () => void {
  function onNote(e: Event) {
    show((e as CustomEvent<string>).detail);
  }
  target.addEventListener(ROOM_MOVE_NOTE_EVENT, onNote);
  return () => target.removeEventListener(ROOM_MOVE_NOTE_EVENT, onNote);
}
