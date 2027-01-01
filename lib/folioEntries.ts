import type { FolioPayment } from "@/lib/posTypes";

export const FOLIO_REASON_MAX = 300;

export const FOLIO_METHOD_LABELS: Record<FolioPayment["method"], string> = { CASH: "Cash", CARD: "Card", OTHER: "Other" };

// What a line of the folio's payment list is called.
export function folioEntryLabel(entry: FolioPayment): string {
  if (entry.kind === "REFUND") return `Refund · ${FOLIO_METHOD_LABELS[entry.method]}`;
  if (entry.kind === "CANCELLATION") return `Cancelled ${Number(entry.amount) > 0 ? "refund" : "payment"} · ${FOLIO_METHOD_LABELS[entry.method]}`;
  return FOLIO_METHOD_LABELS[entry.method];
}

// Mirrors the server: anything still standing can be cancelled, a cancellation can't.
export function mayCancelEntry(entry: FolioPayment, isAdmin: boolean): boolean {
  return isAdmin && entry.kind !== "CANCELLATION" && entry.cancelled !== true;
}

export function reasonProblem(reason: string): string | null {
  const text = reason.trim();
  if (!text) return "Write a reason.";
  return text.length > FOLIO_REASON_MAX ? `At most ${FOLIO_REASON_MAX} characters.` : null;
}

// The method in words, for the guest's printed bill.
export function folioMethodLabel(method: FolioPayment["method"]): string {
  return { CASH: "cash", CARD: "card", OTHER: "transfer or other" }[method];
}
