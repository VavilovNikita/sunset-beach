import type { FolioPayment } from "@/lib/posTypes";

export const FOLIO_REASON_MAX = 300;

// What a line of the folio's payment list is called.
export function folioEntryLabel(entry: FolioPayment): string {
  if (entry.kind === "REFUND") return `Refund · ${entry.method}`;
  if (entry.kind === "CANCELLATION") return `Cancelled ${Number(entry.amount) > 0 ? "refund" : "payment"} · ${entry.method}`;
  return entry.method;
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

// The method in words, for the guest's printed bill (the staff list keeps the codes).
export function folioMethodLabel(method: FolioPayment["method"]): string {
  return { CASH: "cash", CARD: "card", OTHER: "transfer or other" }[method];
}
