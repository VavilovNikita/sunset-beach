// Shared client-side calls for POST /bookings/{id}/relocate(/quote) and
// POST /bookings/{id}/undo-relocation — mirrors lib/bookingScheduleClient.ts's exact pattern
// (same ok/error result shape, same adminRequest use) so the calendar grid and the booking
// card panel read these the same way the schedule quote/apply calls already do.
import { adminRequest, type AdminResult } from "@/lib/adminFetch";
import type { Booking, RelocationInput, RelocationQuote, RelocationUndoInput, RelocationUndoQuote } from "@/lib/types";

export async function quoteBookingRelocation(bookingId: string, input: RelocationInput): Promise<AdminResult<RelocationQuote>> {
  return adminRequest<RelocationQuote>(
    `/bookings/${bookingId}/relocate/quote`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not price this relocation."
  );
}

export async function applyBookingRelocation(bookingId: string, input: RelocationInput): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(
    `/bookings/${bookingId}/relocate`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not relocate this booking."
  );
}

export async function undoBookingRelocation(bookingId: string, input: RelocationUndoInput): Promise<AdminResult<Booking>> {
  return adminRequest<Booking>(
    `/bookings/${bookingId}/undo-relocation`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not undo this relocation."
  );
}

export async function quoteUndoRelocation(bookingId: string, input: RelocationUndoInput): Promise<AdminResult<RelocationUndoQuote>> {
  return adminRequest<RelocationUndoQuote>(
    `/bookings/${bookingId}/undo-relocation/quote`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    "Could not load what the stay would cost."
  );
}
