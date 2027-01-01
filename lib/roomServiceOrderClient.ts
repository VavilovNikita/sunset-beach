// Client for the authenticated room-service ordering screen (app/guest/room-service/page.tsx) —
// goes through /api/guest-proxy (the httpOnly guest-session cookie, forwarded server-side as
// Authorization: Bearer) rather than PUBLIC_PROXY_URL, unlike lib/guestOrderClient.ts's
// unauthenticated dine-in door: this is an account-gated action against a specific guest's own
// CHECKED_IN booking, not a per-order token anyone holding a QR code can use. Reuses
// GuestOrderView/GuestOrderItem from lib/guestOrderTypes.ts as-is - the backend's GuestOrderApi
// returns the exact same shape as PublicOrderingApi (see that schema's own openapi.yaml
// description), so there's nothing here worth a near-duplicate type for.
import { ORDER_ANSWER_LOST, REQUEST_KEY_HEADER, createRequestKeys, sendOnce } from "@/lib/guestRequest";
import { requestJson, type JsonResult } from "@/lib/requestJson";
import type { OrderItemInput } from "@/lib/posTypes";
import type { GuestOrderView } from "@/lib/guestOrderTypes";

export type GuestResult<T> = JsonResult<T>;

const keys = createRequestKeys();

export async function guestProxyRequest<T>(path: string, init: RequestInit | undefined, fallbackError: string): Promise<GuestResult<T>> {
  return requestJson<T>(`/api/guest-proxy${path}`, { credentials: "include", cache: "no-store", ...init }, fallbackError);
}

// Everything the guest ordered during the stay they are in now, newest first.
export function fetchRoomServiceOrders(): Promise<GuestResult<GuestOrderView[]>> {
  return guestProxyRequest<GuestOrderView[]>("/orders", undefined, "Your orders could not be loaded.");
}

export function submitRoomServiceOrder(bookingId: string, items: OrderItemInput[]): Promise<GuestResult<GuestOrderView>> {
  return sendOnce(
    keys,
    JSON.stringify(["new", bookingId, items]),
    (key) =>
      guestProxyRequest<GuestOrderView>(
        "/orders",
        { method: "POST", headers: { "Content-Type": "application/json", [REQUEST_KEY_HEADER]: key }, body: JSON.stringify({ bookingId, items }) },
        "Could not place your order — try again."
      ),
    ORDER_ANSWER_LOST
  );
}

export function addRoomServiceOrderItems(orderId: string, items: OrderItemInput[]): Promise<GuestResult<GuestOrderView>> {
  return sendOnce(
    keys,
    JSON.stringify([orderId, items]),
    (key) =>
      guestProxyRequest<GuestOrderView>(
        `/orders/${orderId}/items`,
        { method: "POST", headers: { "Content-Type": "application/json", [REQUEST_KEY_HEADER]: key }, body: JSON.stringify(items) },
        "Could not add that to your order — try again."
      ),
    ORDER_ANSWER_LOST
  );
}

