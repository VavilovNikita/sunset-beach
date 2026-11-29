import { describe, expect, it } from "vitest";
import { rearrangeInput } from "./rearrange";
import type { BookingScheduleQuote } from "./types";

const input = { checkIn: "2034-03-09", checkOut: "2034-03-13", roomUnitId: "u1" };
const quote: BookingScheduleQuote = {
  totalPrice: "4000.00",
  nights: 4,
  available: false,
  reason: "Room 101 is taken from 12 Mar 2034 by Ann and from 13 Mar 2034 by Ben.",
  canRearrange: true,
  blockers: [
    { bookingId: "a", segmentId: "s1", guestName: "Ann", action: "MOVE", roomUnitId: "u2", text: "Move Ann's booking to Room 102" },
    { bookingId: "b", segmentId: "s2", guestName: "Ben", action: "UNASSIGN", text: "Leave Ben without a room for now" },
  ],
};

describe("rearrangeInput", () => {
  it("sends the plan as it was shown", () => {
    expect(rearrangeInput(input, quote)).toEqual({
      ...input,
      steps: [
        { segmentId: "s1", roomUnitId: "u2" },
        { segmentId: "s2", roomUnitId: null },
      ],
    });
  });

  it("offers nothing unless the server does", () => {
    expect(rearrangeInput(input, { ...quote, canRearrange: undefined })).toBeNull();
    expect(rearrangeInput(input, { ...quote, blockers: [] })).toBeNull();
    expect(rearrangeInput({ ...input, roomUnitId: null }, quote)).toBeNull();
  });
});
