import { STALE_AFTER_HOURS } from "@/lib/staleWork";
import type { ShiftSummary } from "@/lib/posTypes";
import { formatTimestamp } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import { moneyProblem } from "@/lib/moneyInput";
import { staffName } from "@/lib/staffName";

// What the drawer should hold is the server's figure (ShiftSummary.expectedCash). The one thing worked out here is the
// difference while the cashier is still typing the count - like cash change, it is about the notes in their hand; the
// server works out its own on closing. Shared by the till's panel and the phone's.
type ReconciledCash = { expectedCash: number; counted: number | null; discrepancy: number | null };

export function reconcileCash(shift: ShiftSummary, countedInput: string): ReconciledCash {
  const expectedCash = Number(shift.expectedCash);
  // An amount with an error (three decimals, not a number) is not counted: no "Counted" figure, no discrepancy.
  const typed = countedInput && moneyProblem([countedInput]) === null ? Number(countedInput) : null;
  const counted = shift.closingCashCounted != null ? Number(shift.closingCashCounted) : typed;
  const discrepancy = counted !== null ? counted - expectedCash : null;
  return { expectedCash, counted, discrepancy };
}

// A drawer that does not match the books, or was not counted at all, is closed only with a note saying why (the
// server answers 400 on `notes` without one - ShiftService#close). Whether it matches is the arithmetic above; the
// note counts as written when anything visible is left after trimming. The server is the judge
// (it also ignores no-break spaces and zero-width characters); this only spares the round trip.
export function closeNoteRequired(discrepancy: number | null): boolean {
  return discrepancy !== 0;
}

// What the Notes field says when the close is pressed without the required note, and beside its label before that.
export function closeNoteProblem(discrepancy: number | null): string {
  return discrepancy === null
    ? "Count the cash, or write a note saying why it was not counted."
    : "Write a note saying why the drawer does not match before closing the shift.";
}

export function closeNoteReason(discrepancy: number | null): string {
  return discrepancy === null ? "required if the cash is not counted" : "required - the drawer does not match";
}

export function closeNoteMissing(discrepancy: number | null, notes: string): boolean {
  return closeNoteRequired(discrepancy) && notes.replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, "") === "";
}

// The "who opened this drawer, when, with how much" facts shown at the top of an open or closed
// shift on every shift screen (admin panel, phone panel, shift report). Display only - the float
// is the server's own figure, never re-derived.
type ShiftOpeningFacts = { openedBy: string; openedAt: string; openingFloat: string };

export function shiftOpeningFacts(shift: Pick<ShiftSummary, "openedByName" | "openedByEmail" | "openedAt" | "openingCashFloat">): ShiftOpeningFacts {
  return {
    openedBy: staffName(shift.openedByName, shift.openedByEmail),
    openedAt: formatTimestamp(shift.openedAt),
    openingFloat: shift.openingCashFloat != null ? `${formatBaht(shift.openingCashFloat)}` : "Not entered",
  };
}

type ShiftMoneyRow = { label: string; value: string; strong?: boolean; off?: boolean };

// The three blocks of components/ShiftMoney. Money for bookings used to be left out of two of the three screens, so a
// shift read "Cash 5,640, expected 111,040" with nothing to explain the difference.
export function shiftMoney(shift: ShiftSummary): { title: string; rows: ShiftMoneyRow[] }[] {
  const t = shift.totals;
  const other = (amount: string | undefined): ShiftMoneyRow[] => (Number(amount ?? 0) !== 0 ? [{ label: "Other", value: formatBaht(amount) }] : []);
  const drawer: ShiftMoneyRow[] = [
    { label: "Opening cash float", value: shift.openingCashFloat != null ? formatBaht(shift.openingCashFloat) : "Not entered" },
    { label: "Cash from orders", value: formatBaht(t.cash) },
    { label: "Cash for bookings", value: formatBaht(t.folioCash ?? 0) },
    { label: "Expected cash", value: formatBaht(shift.expectedCash), strong: true },
  ];
  if (shift.status === "CLOSED") {
    const discrepancy = shift.discrepancy ?? null;
    drawer.push({ label: "Counted cash", value: countedCashLabel(shift) });
    if (discrepancy !== null) {
      drawer.push({ label: "Discrepancy", value: discrepancyLabel({ status: shift.status, discrepancy }), off: Number(discrepancy) !== 0 });
    }
  }
  return [
    {
      title: "Orders",
      rows: [
        { label: "Cash", value: formatBaht(t.cash) },
        { label: "Card", value: formatBaht(t.card) },
        ...other(t.other),
        { label: "Charged to rooms", value: formatBaht(t.roomCharge) },
        { label: "Payments", value: String(t.paymentCount) },
      ],
    },
    {
      title: "Bookings",
      rows: [{ label: "Cash", value: formatBaht(t.folioCash ?? 0) }, { label: "Card", value: formatBaht(t.folioCard ?? 0) }, ...other(t.folioOther)],
    },
    { title: "Cash drawer", rows: drawer },
  ];
}

// A cash shift is one session at the till - opened with a float, closed by counting the drawer at
// the end of the day. Still open after a day means nobody counted it (a shift open since 2 Sep was
// found by accident), so every shift screen and both POS boards flag it. Same 24h as a forgotten
// order (lib/posOrders.ts#LONG_OPEN_HOURS).
export const LONG_OPEN_SHIFT_HOURS = STALE_AFTER_HOURS;

export function isLongOpenShift(shift: { status: "OPEN" | "CLOSED"; openedAt: string }, now: Date): boolean {
  if (shift.status !== "OPEN") return false;
  const openedAt = new Date(shift.openedAt).getTime();
  if (Number.isNaN(openedAt)) return false;
  return now.getTime() - openedAt >= LONG_OPEN_SHIFT_HOURS * 3600_000;
}

// The history table's two reconciliation cells. A closed shift whose drawer was never counted is "Not counted"
// (nothing to reconcile - not the same as a counted drawer that matched); an open shift has nothing yet ("—").
// A counted drawer always shows its signed difference, "฿0" included, so the column reads in one style.
export function countedCashLabel(s: { status: "OPEN" | "CLOSED"; closingCashCounted: string | null; cashNotCounted?: boolean }): string {
  if (s.closingCashCounted !== null) return `${formatBaht(s.closingCashCounted)}`;
  return s.status === "CLOSED" || s.cashNotCounted ? "Not counted" : "—";
}

export function discrepancyLabel(s: { status: "OPEN" | "CLOSED"; discrepancy: string | null; cashNotCounted?: boolean; closingCashCounted?: string | null }): string {
  if (s.discrepancy === null) return s.status === "CLOSED" || s.cashNotCounted ? "Not counted" : "—";
  const d = Number(s.discrepancy);
  if (d === 0) return "฿0";
  return `${d > 0 ? "+" : "−"}${formatBaht(Math.abs(d))}`;
}
