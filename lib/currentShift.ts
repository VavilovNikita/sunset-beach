import type { ShiftSummary } from "@/lib/posTypes";

// What a shift screen may show. "failed" is not "none": a cashier whose drawer is open must never be offered
// "Open a shift" because one request didn't come back.
export type CurrentShift = { state: "open"; shift: ShiftSummary } | { state: "none" } | { state: "failed"; error: string };

type Answer<T> = { ok: true; data: T } | { ok: false; error: string };

// GET /shifts/current says which shift is the caller's (404 = none), without its totals; GET /shifts/{id} has them.
// A shift whose totals could not be read is "failed" too: the screens print the totals, and drawing them from the
// first answer crashed the page.
export async function loadCurrentShift(
  current: () => Promise<Answer<{ id: string } | null>>,
  summary: (id: string) => Promise<Answer<ShiftSummary>>
): Promise<CurrentShift> {
  const mine = await current();
  if (!mine.ok) return { state: "failed", error: mine.error };
  if (mine.data === null) return { state: "none" };
  const full = await summary(mine.data.id);
  return full.ok ? { state: "open", shift: full.data } : { state: "failed", error: full.error };
}
