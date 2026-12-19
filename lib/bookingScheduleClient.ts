// Shared client-side calls for POST /bookings/{id}/schedule/quote and PATCH
// /bookings/{id}/schedule — used by both the booking calendar grid (drag/resize/move) and the
// booking detail page's schedule form (the non-mouse fallback for the same operation), so the
// two paths can't drift in how they build the request or read the response.
import { adminRequest, type AdminResult } from "@/lib/adminFetch";
import { announceRoomMove } from "@/lib/roomMoveNote";
import type { Booking, BookingRearrangeInput, BookingScheduleInput, BookingScheduleQuote } from "@/lib/types";

export async function quoteBookingSchedule(bookingId: string, input: BookingScheduleInput): Promise<AdminResult<BookingScheduleQuote>> {
  return adminRequest<BookingScheduleQuote>(
    `/bookings/${bookingId}/schedule/quote`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not price this change."
  );
}

export async function applyBookingSchedule(bookingId: string, input: BookingScheduleInput): Promise<AdminResult<Booking>> {
  const result = await adminRequest<Booking>(
    `/bookings/${bookingId}/schedule`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not apply this change."
  );
  if (result.ok) announceRoomMove(result.data.roomMoveNote);
  return result;
}

export async function rearrangeAndExtend(bookingId: string, input: BookingRearrangeInput): Promise<AdminResult<Booking>> {
  const result = await adminRequest<Booking>(
    `/bookings/${bookingId}/schedule/rearrange`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not rearrange the rooms."
  );
  if (result.ok) announceRoomMove(result.data.roomMoveNote);
  return result;
}
