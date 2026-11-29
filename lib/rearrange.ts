// "Rearrange and extend" (BookingScheduleQuote.blockers / canRearrange): what is sent back is the plan the desk read,
// unchanged - the server refuses it if the rooms have moved on since.
import type { BookingRearrangeInput, BookingScheduleInput, BookingScheduleQuote } from "@/lib/types";

/** The request for a quote the server offers to rearrange; null when it offers nothing of the kind. */
export function rearrangeInput(input: BookingScheduleInput, quote: BookingScheduleQuote): BookingRearrangeInput | null {
  if (!quote.canRearrange || !input.roomUnitId || !quote.blockers?.length) return null;
  return {
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    roomUnitId: input.roomUnitId,
    steps: quote.blockers.map((b) => ({ segmentId: b.segmentId, roomUnitId: b.roomUnitId ?? null })),
  };
}
