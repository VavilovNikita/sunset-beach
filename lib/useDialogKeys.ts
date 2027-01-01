"use client";

import { useEffect, useRef } from "react";
import { openDialogKeys } from "@/lib/dialogKeys";

// Escape, the focus and Tab for an overlay (lib/dialogKeys.ts). `useCloseOnBrowserBack` calls it, so an overlay that
// uses that one needs nothing else; on its own it is for a box that leaves the Back button alone.
export function useDialogKeys(active: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // What had the focus before the overlay was drawn - read in the render, because a field with autoFocus has taken it
  // by the time an effect runs.
  const opener = useRef<Element | null>(null);
  const wasActive = useRef(false);
  if (active && !wasActive.current && typeof document !== "undefined") opener.current = document.activeElement;
  wasActive.current = active;

  useEffect(() => {
    if (!active) return;
    return openDialogKeys(() => onCloseRef.current(), opener.current);
  }, [active]);
}
