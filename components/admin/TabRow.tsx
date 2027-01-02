"use client";

import { useEffect, useRef } from "react";
import { TAB_ROW } from "@/lib/ui";

// A page's row of sections (lib/ui.ts). On a phone it scrolls sideways, so the open one is brought into view - a link
// to the last report used to show a row with nothing underlined in it. `current` is what changes with the open tab.
export default function TabRow({ current, role, className = "", children }: { current: string; role?: "tablist"; className?: string; children: React.ReactNode }) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const open = row?.querySelector<HTMLElement>('[aria-current="page"],[aria-selected="true"]');
    if (!row || !open || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft += open.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - open.offsetWidth) / 2;
  }, [current]);
  return (
    <div ref={rowRef} role={role} className={`${TAB_ROW} ${className}`}>
      {children}
    </div>
  );
}
