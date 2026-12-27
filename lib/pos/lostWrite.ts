import type { DraftOrderTarget } from "@/lib/posDraftOrder";
import type { Order } from "@/lib/posTypes";

// The floor loses its signal, and an answer lost on the way back looks exactly like a request that never arrived.
// "Try again" then starts a second ticket on the table, or puts a second dish on it. These decide, from what the
// server has now, whether the write went through - see createOrderWithItem / addOrderItem in ordersClient.ts.

// No answer at all, or an error from the server or the proxy in front of it: whether it was written isn't known.
export function answerWasLost(result: { ok: boolean; status: number }): boolean {
  return !result.ok && (result.status === 0 || result.status >= 500);
}

// The ticket a draft just started: an open one on that table (or under that name) holding nothing but the item sent.
// A ticket with neither a table nor a name can't be told from a colleague's, so it is never guessed.
export function startedTicket(orders: readonly Order[], draft: DraftOrderTarget, item: { menuItemId: string; quantity: number }): Order | null {
  if (!draft.tableId && !draft.guestName) return null;
  return (
    orders.find(
      (o) =>
        o.status === "OPEN" &&
        o.tableId === draft.tableId &&
        (draft.tableId !== null || o.guestName === draft.guestName) &&
        o.items.length === 1 &&
        o.items[0].menuItemId === item.menuItemId &&
        o.items[0].quantity === item.quantity &&
        o.items[0].sentAt === null
    ) ?? null
  );
}

export function quantityOnTicket(order: Order, menuItemId: string): number {
  return order.items.filter((i) => i.menuItemId === menuItemId).reduce((sum, i) => sum + i.quantity, 0);
}

export const TICKET_NOT_KNOWN = "No connection — it isn’t known whether the ticket was started. Look at the board when the connection is back before starting it again.";
export const ITEM_NOT_KNOWN = "No connection — it isn’t known whether the item was added. Look at the ticket when the connection is back before adding it again.";
