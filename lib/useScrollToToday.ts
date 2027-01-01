import { useEffect, useRef } from "react";

// Opens a month table at today's column instead of day 1 (the Grid and Attendance tabs; RatesAvailabilityGrid does the
// same with its fixed column width). One day stays visible before it; a month without today starts at its first day.
// Runs when the month changes, never on a refresh - that would pull the table from under whoever is working in it.
// The head cell of today carries `data-today`, the frozen first column is the row's first cell.
export function useScrollToToday(monthKey: string) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const today = box.querySelector<HTMLTableCellElement>("th[data-today]");
    const frozen = today?.parentElement?.firstElementChild as HTMLElement | null | undefined;
    if (!today || !frozen) {
      box.scrollLeft = 0;
      return;
    }
    // Measured against the box itself: the head cells are sticky, so their offsetLeft counts from the page, not the table.
    const left = today.getBoundingClientRect().left - box.getBoundingClientRect().left - box.clientLeft + box.scrollLeft;
    box.scrollLeft = Math.max(0, left - frozen.offsetWidth - today.offsetWidth);
  }, [monthKey]);
  return boxRef;
}
