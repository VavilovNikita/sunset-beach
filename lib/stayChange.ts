// What the screens offer for changing a stay, mirroring two of the server's refusals so no control can only fail:
// the room and dates of a stay that is over (409), and moving an arrival to a past date below MANAGER (403). Pure.
import type { Booking } from "@/lib/types";

/** Why nothing about this stay's dates and rooms can be changed any more, or null while it can. */
export function stayOverNote(booking: Pick<Booking, "status" | "occupancyStatus">): string | null {
  if (booking.status === "CANCELLED") return "This booking is cancelled, so the dates and room can't be changed.";
  if (booking.occupancyStatus === "CHECKED_OUT") return "This guest has checked out, so the dates and room can't be changed.";
  return null;
}

/**
 * The earliest arrival the date picker offers (`YYYY-MM-DD`, undefined = any). Below MANAGER a past date can't be
 * picked, except that a stay which already began keeps its own arrival.
 */
export function earliestArrival(currentCheckIn: string, todayKey: string, mayBackdate: boolean): string | undefined {
  if (mayBackdate) return undefined;
  return currentCheckIn < todayKey ? currentCheckIn : todayKey;
}
