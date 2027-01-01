// What a booking form sends to PATCH /bookings/{id}: only the fields that were changed in it. The server leaves an
// omitted field as it is. The form used to send everything it was opened with, so a payment note saved in a tab opened
// before the guest paid carried the old "Confirmed" back - and that took the room's revenue out of the books.
// Pure, tested in bookingChanges.test.ts.

export type BookingFormValues = {
  // The booking page's form only; the calendar panel doesn't edit them.
  guestName?: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  status: string;
  paymentNote: string | null;
  channel: string;
  purpose: string;
  adults: number;
  children: number;
  breakfastGuests: number | null;
  breakfastRate: number | null;
};

export function changedBookingFields(opened: BookingFormValues, now: BookingFormValues): Partial<BookingFormValues> {
  const changed = Object.fromEntries(
    Object.entries(now).filter(([key, value]) => value !== opened[key as keyof BookingFormValues])
  ) as Partial<BookingFormValues>;
  // One fact in two fields: the server judges them together.
  if ("breakfastGuests" in changed || "breakfastRate" in changed) {
    changed.breakfastGuests = now.breakfastGuests;
    changed.breakfastRate = now.breakfastRate;
  }
  return changed;
}
