// Shared request helper for admin Client Components that write data — mirrors
// lib/pos/posFetch.ts's posRequest exactly (same result shape, same "No connection" wording),
// kept as its own file rather than imported from lib/pos/. The one exception is the order ticket
// (components/OrderTicket.tsx), shared by both surfaces, which uses lib/pos/ordersClient.ts.
//
// Before this existed, every admin write (components/admin/pos/*, components/admin/
// BookingCardPanel.tsx, lib/bookingScheduleClient.ts and friends) called fetch() directly and
// only checked `!res.ok` — a thrown fetch (network drop, DNS failure, timeout) was never caught,
// so it propagated as an unhandled rejection: a "Sending…"/"Closing…" button stayed stuck forever
// with nothing on screen telling staff what happened, and in a couple of spots (RoomChargeLink's
// booking list, OrderTicket's cancel) a failed request was silently swallowed into an empty-but-
// plausible-looking state instead. Worst on money-moving actions (closing a POS order, charging a
// room), where a silent failure reads as a completed payment. Routing those calls through here
// gives every admin write the same explicit, visible failure the /pos section already had.
import { ADMIN_API_URL } from "@/lib/backend";
import { jsonInit, requestJson, withSignInEnded, type JsonResult } from "@/lib/requestJson";

export type AdminResult<T> = JsonResult<T>;

export async function adminRequest<T>(path: string, init: RequestInit | undefined, fallbackError: string): Promise<AdminResult<T>> {
  return withSignInEnded(await requestJson<T>(`${ADMIN_API_URL}${path}`, { credentials: "include", ...init }, fallbackError));
}

export const adminJsonInit = jsonInit;
