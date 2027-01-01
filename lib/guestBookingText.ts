import type { GuestBooking } from "@/lib/guestSession";

// How a booking is worded on the guest's own account page.
export const GUEST_STATUS_LABEL: Record<GuestBooking["status"], string> = {
  NEW: "Requested",
  CONFIRMED: "Confirmed",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};

// What the word means for the guest, while they still wait for the stay. null once they have arrived: the word is
// about the booking, and there is nothing left to wait for.
export function guestStatusMeaning(status: GuestBooking["status"], occupancy: GuestBooking["occupancyStatus"]): string | null {
  if (occupancy !== "EXPECTED") return null;
  if (status === "NEW") return "We have your request. The room is not confirmed yet — we'll email you once it is.";
  if (status === "CONFIRMED") return "Your booking is confirmed. We're expecting you.";
  if (status === "PAID") return "Your booking is confirmed and the room is paid.";
  return null;
}

export function guestPartyText(adults: number, children: number): string {
  const adultsText = `${adults} ${adults === 1 ? "adult" : "adults"}`;
  return children > 0 ? `${adultsText}, ${children} ${children === 1 ? "child" : "children"}` : adultsText;
}
