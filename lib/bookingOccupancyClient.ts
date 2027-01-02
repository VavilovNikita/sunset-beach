// Shared client-side calls for guest occupancy (POST /bookings/{id}/check-in,
// POST /bookings/{id}/check-out and its GET .../check-out/preview, POST /bookings/{id}/no-show)
// and the front desk's daily GET /bookings/today board. Mirrors lib/bookingRepriceClient.ts's
// exact pattern (same ok/error result shape, same adminRequest use).
import { adminRequest, type AdminResult } from "@/lib/adminFetch";
import type { Booking, CheckInResult, CheckOutInput, CheckOutPreview, CheckOutResult } from "@/lib/types";

export async function checkInBooking(bookingId: string): Promise<AdminResult<CheckInResult>> {
  return adminRequest<CheckInResult>(`/bookings/${bookingId}/check-in`, { method: "POST" }, "Could not check in.");
}

// No input = check out without touching dates or price (a guest leaving on their checkOut day).
export async function checkOutBooking(bookingId: string, input?: CheckOutInput): Promise<AdminResult<CheckOutResult>> {
  const init: RequestInit = input
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }
    : { method: "POST" };
  return adminRequest<CheckOutResult>(`/bookings/${bookingId}/check-out`, init, "Could not check out.");
}

export async function previewCheckOut(bookingId: string): Promise<AdminResult<CheckOutPreview>> {
  return adminRequest<CheckOutPreview>(`/bookings/${bookingId}/check-out/preview`, undefined, "Could not load the check-out details.");
}

export async function markBookingNoShow(bookingId: string): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(`/bookings/${bookingId}/no-show`, { method: "POST" }, "Could not mark as no-show.");
}

// Back to Expected, while the stay is not over (409 otherwise).
export async function undoBookingNoShow(bookingId: string): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(`/bookings/${bookingId}/no-show/undo`, { method: "POST" }, "Could not undo the no-show.");
}

// A check-in or check-out pressed on the wrong guest, taken back the same hotel day (MANAGER+ on the server).
export async function undoOccupancy(bookingId: string, which: "CHECK_IN" | "CHECK_OUT"): Promise<AdminResult<Booking>> {
  return which === "CHECK_IN"
    ? adminRequest<Booking>(`/bookings/${bookingId}/check-in/undo`, { method: "POST" }, "Could not undo the check-in.")
    : adminRequest<Booking>(`/bookings/${bookingId}/check-out/undo`, { method: "POST" }, "Could not undo the check-out.");
}

// The nights a guest who checked out still holds, given back for sale (MANAGER+ on the server).
export async function releaseHeldNights(bookingId: string, chargeUnusedNights: boolean): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(
    `/bookings/${bookingId}/release-nights`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chargeUnusedNights }) },
    "Could not release the nights."
  );
}

// A guest who stayed but was never checked in, recorded after the stay is over (MANAGER+ on the server).
export async function recordStay(bookingId: string): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(`/bookings/${bookingId}/record-stay`, { method: "POST" }, "Could not record the stay.");
}
