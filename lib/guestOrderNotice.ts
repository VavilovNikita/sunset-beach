import type { GuestOrderView } from "@/lib/guestOrderTypes";

// What the guest reads after Send. An order saved while no printer could tell the kitchen about it must not read like
// one that is being cooked (the server's sentence, GuestOrderView.staffNotice).
export type SentNotice = { text: string; problem: boolean };

export function sentNotice(order: GuestOrderView): SentNotice {
  return order.staffNotice ? { text: order.staffNotice, problem: true } : { text: "Your order has been sent.", problem: false };
}

// Which of the guest's orders of this stay another round goes to: the newest still open one of that room, else a new
// order. `roomLabel` only matters for a guest with two rooms; an order that can't be told apart gets no lines of
// another room's.
export function orderToAddTo(orders: readonly GuestOrderView[], room: { label: string | null; only: boolean }): GuestOrderView | null {
  return (
    orders.find(
      (o) => (o.status === "OPEN" || o.status === "SENT") && (room.only || (room.label !== null && o.locationLabel === `Room ${room.label}`))
    ) ?? null
  );
}
