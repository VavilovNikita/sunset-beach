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
