import { tableTitle } from "@/lib/posOrders";

// A POS order is only created together with its first line (POST /orders with `items`), never
// when a table is merely opened - tapping a free table and walking away used to leave an empty
// order holding the table as busy, which then got "closed" into a ฿0 payment in the history. Until
// the first item is added, the ticket screen is a draft that exists only in the URL: which table
// (or which walk-up ticket name) it's for.
export type DraftOrderTarget = { tableId: string | null; guestName: string | null };

export function draftOrderHref(basePath: string, target: { tableId?: string | null; guestName?: string | null }): string {
  const params = new URLSearchParams();
  if (target.tableId) params.set("tableId", target.tableId);
  if (target.guestName && target.guestName.trim()) params.set("guestName", target.guestName.trim());
  const query = params.toString();
  return `${basePath}/new${query ? `?${query}` : ""}`;
}

export function parseDraftTarget(searchParams: { tableId?: string; guestName?: string }): DraftOrderTarget {
  const tableId = searchParams.tableId?.trim() || null;
  const guestName = searchParams.guestName?.trim() || null;
  return { tableId, guestName };
}

// The body of the one POST /orders that creates the order and its first line together. The draft was opened from a table
// that looked free, so the server is asked to refuse if it no longer is (`onlyIfTableFree`, a 409): two waiters who
// tapped the same table used to make two bills without a word. `separateBill` is the answer "yes, a second one".
export function draftOrderBody(
  target: DraftOrderTarget,
  item: { menuItemId: string; quantity: number; note?: string | null },
  separateBill = false
) {
  return {
    ...(target.tableId ? { tableId: target.tableId, onlyIfTableFree: !separateBill } : {}),
    ...(target.guestName ? { guestName: target.guestName } : {}),
    items: [{ menuItemId: item.menuItemId, quantity: item.quantity, note: item.note || null }],
  };
}

// The question when the table got an order meanwhile.
export function tableTakenQuestion(tableLabel: string | null, orders: readonly { number: number; guestName: string | null }[]): string {
  const named = orders.map((o) => `#${o.number}${o.guestName ? ` (${o.guestName})` : ""}`).join(", ");
  const table = tableLabel === null ? "This table" : tableTitle(tableLabel);
  return orders.length === 1
    ? `${table} already has order ${named} — open it, or start a separate bill?`
    : `${table} already has orders ${named} — open one, or start a separate bill?`;
}
