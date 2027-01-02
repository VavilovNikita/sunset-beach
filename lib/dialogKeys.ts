// The keyboard half of an overlay (lib/useCloseOnBrowserBack.ts calls it through lib/useDialogKeys.ts, so every modal,
// dialog and side panel has it): focus goes into the box when it opens, Tab stays inside it, Escape closes it like its own
// Cancel, and the focus returns to what opened it. Overlays stack; only the topmost hears the keys.
//
// The box is the newest `role="dialog"` on the page that no other overlay has taken. Focus goes to the box itself
// unless a field in it already has it (autoFocus): putting it on the first button would make an Enter pressed out of
// habit an answer, and on a field would open the phone's keyboard.
//
// Neither Escape nor Back throws typed text away: when a field in the box differs from what it held when it was entered, the
// question of components/DiscardTypedText.tsx (rendered by HydrationGate) comes first. While the box (or a form in
// it) is marked `aria-busy`, a request is running and Escape does nothing.

type Layer = { close: () => void; box: HTMLElement | null; opener: Element | null; entered: Map<Field, string> };
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const layers: Layer[] = [];
let askDiscard: ((discard: () => void) => void) | null = null;

export function onDiscardQuestion(ask: (discard: () => void) => void): () => void {
  askDiscard = ask;
  return () => {
    if (askDiscard === ask) askDiscard = null;
  };
}

// A search box filters a list; losing what it holds loses nothing.
const NOT_TYPED = new Set(["search", "button", "submit", "reset", "hidden", "image"]);

export function fieldValue(field: { type: string; value: string; checked?: boolean }): string {
  return field.type === "checkbox" || field.type === "radio" ? String(field.checked ?? false) : field.value;
}

export function hasTyped(entered: Iterable<[{ type: string; value: string; checked?: boolean }, string]>): boolean {
  for (const [field, before] of entered) if (!NOT_TYPED.has(field.type) && fieldValue(field) !== before) return true;
  return false;
}

// A panel that stays open after a save: what its fields hold now is saved, so Escape has nothing to ask about.
export function forgetTyped(): void {
  layers.forEach((layer) => layer.entered.clear());
}

function typedIn(layer: Layer): boolean {
  return hasTyped(Array.from(layer.entered).filter(([field]) => field.isConnected)); // a form that was closed asks nothing
}

// Asks before `close` when the topmost overlay holds typed text, and says whether it asked (Back, which has already
// happened by then, needs to know).
export function askIfTyped(close: () => void): boolean {
  const top = layers[layers.length - 1];
  if (!top || !askDiscard || !typedIn(top)) return false;
  askDiscard(close);
  return true;
}

// Where Tab goes from `current` (-1: the focus is on the box itself or outside it) among `count` stops, or null when
// the browser's own step stays inside.
export function tabTarget(current: number, count: number, backwards: boolean): number | null {
  if (count === 0) return -1;
  if (current === -1) return backwards ? count - 1 : 0;
  if (backwards) return current === 0 ? count - 1 : null;
  return current === count - 1 ? 0 : null;
}

// A box, or a form in it, says `aria-busy` while its request is running; closing it then would hide the answer.
const BUSY = '[aria-busy="true"]';

const TAB_STOPS =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

function tabStops(box: HTMLElement): HTMLElement[] {
  return Array.from(box.querySelectorAll<HTMLElement>(TAB_STOPS)).filter((el) => el.getClientRects().length > 0);
}

function isField(el: EventTarget | null): el is Field {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function noteEntered(layer: Layer, el: EventTarget | null) {
  if (isField(el) && layer.box?.contains(el) && !layer.entered.has(el)) layer.entered.set(el, fieldValue(el));
}

function onFocusIn(e: FocusEvent) {
  const top = layers[layers.length - 1];
  if (top) noteEntered(top, e.target);
}

function onKeyDown(e: KeyboardEvent) {
  const top = layers[layers.length - 1];
  if (!top || e.defaultPrevented || e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    if (top.box && (top.box.matches(BUSY) || top.box.querySelector(BUSY))) return;
    if (!askIfTyped(top.close)) top.close();
  } else if (e.key === "Tab" && top.box) {
    const stops = tabStops(top.box);
    const target = tabTarget(stops.indexOf(document.activeElement as HTMLElement), stops.length, e.shiftKey);
    if (target === null) return;
    e.preventDefault();
    (stops[target] ?? top.box).focus();
  }
}

export function openDialogKeys(close: () => void, opener: Element | null): () => void {
  const taken = new Set(layers.map((l) => l.box));
  const boxes = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).filter((el) => !taken.has(el));
  const layer: Layer = { close, box: boxes[boxes.length - 1] ?? null, opener, entered: new Map() };
  if (layers.length === 0) {
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
  }
  layers.push(layer);
  if (layer.box && !layer.box.contains(document.activeElement)) {
    if (!layer.box.hasAttribute("tabindex")) layer.box.tabIndex = -1;
    layer.box.focus({ preventScroll: true });
  } else {
    noteEntered(layer, document.activeElement);
  }

  return () => {
    layers.splice(layers.indexOf(layer), 1);
    if (layers.length === 0) {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    }
    // Only when the focus went with the box: a dialog that led to another control keeps what it chose, and one that is
    // still on the page (it only stopped listening) keeps the focus.
    const lost = !layer.box?.isConnected && (document.activeElement === null || document.activeElement === document.body);
    if (lost && layer.opener instanceof HTMLElement && layer.opener.isConnected) layer.opener.focus({ preventScroll: true });
  };
}
