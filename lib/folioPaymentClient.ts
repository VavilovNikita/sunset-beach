// Shared client-side call for POST /bookings/{id}/folio-payments - mirrors
// lib/bookingRepriceClient.ts's exact pattern (same ok/error result shape, same adminRequest
// use). CASHIER+ on the backend. The GET side (listing payments) is fetched server-side directly
// via backendJson in the booking detail page, not through a client wrapper - see that page.
import { adminRequest, type AdminResult } from "@/lib/adminFetch";
import type { FolioPayment, FolioPaymentInput, FolioRefundInput } from "@/lib/posTypes";

//
// **A lost answer is not a lost payment.** When the connection drops after the server took the payment,
// all the browser knows is "no answer" - and "try again" then records a part-payment twice (the server
// can't tell a second ฿1,000 from a repeated one; only a payment above the balance is refused). So with no
// answer, or an error from the server or the proxy in front of it, this looks at the booking's payments
// before saying anything: found - it went through; not found - it can be tried again; can't look either -
// says that it isn't known, never "try again".
export async function recordFolioPayment(
  bookingId: string,
  input: FolioPaymentInput,
  // The payments already on the screen; null when that list could not be loaded - then an earlier payment of
  // the same sum can't be told from this one, and the answer is "not known".
  knownPaymentIds: readonly string[] | null
): Promise<AdminResult<FolioPayment>> {
  const result = await sendFolioPayment(bookingId, input);
  if (result.ok || (result.status !== 0 && result.status < 500)) return result;
  const now = await adminRequest<FolioPayment[]>(`/bookings/${bookingId}/folio-payments`, undefined, "");
  if (!now.ok || knownPaymentIds === null) return { ok: false, status: 0, error: PAYMENT_NOT_KNOWN };
  const landed = landedPayment(now.data, knownPaymentIds, input);
  if (landed) return { ok: true, data: landed, status: 201 };
  return result.status === 0 ? { ...result, error: PAYMENT_NOT_RECORDED } : result;
}

export const PAYMENT_NOT_KNOWN =
  "No connection — it isn’t known whether this payment was recorded. When the connection is back, reload the page and check the list before recording it again.";
export const PAYMENT_NOT_RECORDED = "No connection — the payment was not recorded. Try again.";

// The payment just sent, among those the booking has now: one this screen had not seen, of the same method and sum.
export function landedPayment(payments: readonly FolioPayment[], knownIds: readonly string[], input: FolioPaymentInput): FolioPayment | null {
  return payments.find((p) => p.kind === "PAYMENT" && !knownIds.includes(p.id) && p.method === input.method && Number(p.amount) === Number(input.amount)) ?? null;
}

// Both are ADMIN on the server, and both are safe to send again when the answer was lost: a payment is cancelled
// once (409 "already cancelled"), a refund stops when the credit is no longer the one on screen.
export async function cancelFolioPayment(bookingId: string, paymentId: string, reason: string): Promise<AdminResult<FolioPayment>> {
  return adminRequest<FolioPayment>(
    `/bookings/${bookingId}/folio-payments/${paymentId}/cancel`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) },
    "Could not cancel this payment."
  );
}

export async function refundFolio(bookingId: string, input: FolioRefundInput): Promise<AdminResult<FolioPayment>> {
  return adminRequest<FolioPayment>(
    `/bookings/${bookingId}/folio-refunds`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not record this refund."
  );
}

async function sendFolioPayment(bookingId: string, input: FolioPaymentInput): Promise<AdminResult<FolioPayment>> {
  return adminRequest<FolioPayment>(
    `/bookings/${bookingId}/folio-payments`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not record this payment."
  );
}
