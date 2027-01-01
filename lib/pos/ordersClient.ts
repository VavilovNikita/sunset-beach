// Thin, typed wrappers around the order endpoints for the /pos section. Unlike the admin POS
// section (components/admin/pos/*), which hand-rolls fetch() inline in every component, every
// call here goes through posRequest so a dropped connection surfaces the same way everywhere —
// see lib/pos/posFetch.ts's comment for why that matters on a restaurant floor.
import { posRequest, posJsonInit, type PosResult } from "@/lib/pos/posFetch";
import { draftOrderBody, type DraftOrderTarget } from "@/lib/posDraftOrder";
import { answerWasLost, ITEM_NOT_KNOWN, quantityOnTicket, startedTicket, TICKET_NOT_KNOWN } from "@/lib/pos/lostWrite";
import type { CloseOrderInput, Order, OrderItemInput, OrderItemVoidInput, PrintAttemptResult, Table } from "@/lib/posTypes";

export async function fetchBoardData(): Promise<PosResult<{ tables: Table[]; orders: Order[] }>> {
  const [tablesRes, openRes, sentRes] = await Promise.all([
    posRequest<Table[]>("/tables", undefined, "Could not load tables."),
    posRequest<Order[]>("/orders?status=OPEN", undefined, "Could not load orders."),
    posRequest<Order[]>("/orders?status=SENT", undefined, "Could not load orders."),
  ]);
  if (!tablesRes.ok) return tablesRes;
  if (!openRes.ok) return openRes;
  if (!sentRes.ok) return sentRes;
  return { ok: true, status: 200, data: { tables: tablesRes.data, orders: [...openRes.data, ...sentRes.data] } };
}

export function fetchOrder(orderId: string): Promise<PosResult<Order>> {
  return posRequest<Order>(`/orders/${orderId}`, undefined, "Could not load this order.");
}

// The first item on a draft ticket (lib/posDraftOrder.ts): creates the order and the line in one
// request, so an order never exists without something on it. With no answer the table is looked at first: the
// ticket is there - carry on with it, never a second one.
export async function createOrderWithItem(draft: DraftOrderTarget, item: OrderItemInput, separateBill = false): Promise<PosResult<Order>> {
  const result = await posRequest<Order>("/orders", posJsonInit("POST", draftOrderBody(draft, item, separateBill)), "Could not start this order.");
  if (!answerWasLost(result)) return result;
  if (!draft.tableId && !draft.guestName) return result.status === 0 ? { ok: false, status: 0, error: TICKET_NOT_KNOWN } : result;
  const query = new URLSearchParams({ status: "OPEN", ...(draft.tableId ? { tableId: draft.tableId } : {}) });
  const now = await posRequest<Order[]>(`/orders?${query.toString()}`, undefined, "");
  if (!now.ok) return { ok: false, status: 0, error: TICKET_NOT_KNOWN };
  const started = startedTicket(now.data, draft, item);
  return started ? { ok: true, status: 201, data: started } : result;
}

// What stands on a table now - asked after the server refused a new order because the table is no longer free.
export async function fetchTableOrders(tableId: string): Promise<PosResult<Order[]>> {
  const [open, sent] = await Promise.all(
    ["OPEN", "SENT"].map((status) =>
      posRequest<Order[]>(`/orders?${new URLSearchParams({ status, tableId }).toString()}`, undefined, "Could not load this table's orders.")
    )
  );
  if (!open.ok) return open;
  if (!sent.ok) return sent;
  return { ok: true, status: 200, data: [...open.data, ...sent.data].sort((a, b) => a.number - b.number) };
}

// The backend accepts a batch (see OrderCreateInput in openapi.yaml) — sending a single-element
// array on every tap keeps the "tap an item, it's on the ticket" flow to one round trip per tap,
// with no client-side cart/staging step to lose track of. `before` is how many of it the ticket on screen has:
// with no answer the ticket is read again, and more than that means the item went on.
export async function addOrderItem(orderId: string, item: OrderItemInput, before: number): Promise<PosResult<Order>> {
  const result = await posRequest<Order>(`/orders/${orderId}/items`, posJsonInit("POST", [item]), "Could not add this item.");
  if (!answerWasLost(result)) return result;
  const now = await fetchOrder(orderId);
  if (!now.ok) return { ok: false, status: 0, error: ITEM_NOT_KNOWN };
  return quantityOnTicket(now.data, item.menuItemId) > before ? now : result;
}

// PATCH .../items/{itemId} replaces the whole line (OrderItemInput - the same required shape as
// adding one), it does not patch just the field given - menuItemId/note must be sent back
// unchanged alongside the new quantity, or the backend rejects the missing required menuItemId.
export function updateOrderItemQuantity(
  orderId: string,
  itemId: string,
  menuItemId: string,
  quantity: number,
  note: string | null
): Promise<PosResult<Order>> {
  return posRequest<Order>(
    `/orders/${orderId}/items/${itemId}`,
    posJsonInit("PATCH", { menuItemId, quantity, note }),
    "Could not update the quantity."
  );
}

export function removeOrderItem(orderId: string, itemId: string): Promise<PosResult<Order>> {
  return posRequest<Order>(`/orders/${orderId}/items/${itemId}`, { method: "DELETE" }, "Could not remove this item.");
}

export function sendOrder(orderId: string): Promise<PosResult<Order>> {
  return posRequest<Order>(`/orders/${orderId}`, posJsonInit("PATCH", { status: "SENT" }), "Could not send this order.");
}

// `reason` is required by the server for an order that was already sent (POST /orders/{id}/cancel:
// MANAGER+, every sent line is voided); for an order nothing was sent from it is not sent at all.
export function cancelOrder(orderId: string, reason?: string): Promise<PosResult<Order>> {
  const init = reason !== undefined ? posJsonInit("POST", { reason }) : { method: "POST" };
  return posRequest<Order>(`/orders/${orderId}/cancel`, init, "Could not cancel this order.");
}

export function closeOrder(orderId: string, input: CloseOrderInput): Promise<PosResult<Order>> {
  return posRequest<Order>(`/orders/${orderId}/close`, posJsonInit("POST", input), "Could not close this order.");
}

export function printPrebill(orderId: string): Promise<PosResult<PrintAttemptResult>> {
  return posRequest<PrintAttemptResult>(`/orders/${orderId}/print-prebill`, { method: "POST" }, "Could not print the pre-bill.");
}

// POST /orders/{id}/print-receipt - CASHIER+, PAID orders only: a copy of the guest receipt,
// regenerated from the order and its payment and marked COPY. Same result shape as the pre-bill.
export function printReceipt(orderId: string): Promise<PosResult<PrintAttemptResult>> {
  return posRequest<PrintAttemptResult>(`/orders/${orderId}/print-receipt`, { method: "POST" }, "Could not reprint the receipt.");
}

// POST .../items/{itemId}/void - MANAGER+ only (the caller hides the button below that). Takes
// `quantity` units off a line the kitchen/bar already has, with a required reason.
export function voidOrderItem(orderId: string, itemId: string, input: OrderItemVoidInput): Promise<PosResult<Order>> {
  return posRequest<Order>(`/orders/${orderId}/items/${itemId}/void`, posJsonInit("POST", input), "Could not void this item.");
}
