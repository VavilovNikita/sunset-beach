"use client";

import { useEffect, useRef } from "react";

// The roster toolbar and the grid are separate parts of a server page. This tells the grid that an action has
// begun outside it, so it drops its own error line - the line's state stays in the grid, nothing is shared.
const EVENT = "sunset:roster-action";

export function announceRosterAction() {
  window.dispatchEvent(new Event(EVENT));
}

export function useOnRosterAction(handler: () => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const listener = () => handlerRef.current();
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, []);
}

// The other way round: something done from inside the grid (the empty month's Generate) has a result to say,
// and the toolbar says it - the empty-month block is gone as soon as the month has entries.
const NOTICE = "sunset:roster-notice";

export function announceRosterNotice(message: string) {
  window.dispatchEvent(new CustomEvent<string>(NOTICE, { detail: message }));
}

export function useOnRosterNotice(handler: (message: string) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const listener = (e: Event) => handlerRef.current((e as CustomEvent<string>).detail);
    window.addEventListener(NOTICE, listener);
    return () => window.removeEventListener(NOTICE, listener);
  }, []);
}
