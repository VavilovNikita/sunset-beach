import { describe, expect, it } from "vitest";
import { changedBookingFields, type BookingFormValues } from "@/lib/bookingChanges";

const opened: BookingFormValues = {
  status: "CONFIRMED",
  paymentNote: null,
  channel: "WALK_IN",
  purpose: "STANDARD",
  adults: 2,
  children: 0,
  breakfastGuests: null,
  breakfastRate: null,
};

describe("changedBookingFields", () => {
  it("never sends a status nobody touched - it may have become PAID since the form was opened", () => {
    expect(changedBookingFields(opened, { ...opened, paymentNote: "Receipt 4471" })).toEqual({ paymentNote: "Receipt 4471" });
  });
  it("sends what was changed, a cleared field as null", () => {
    expect(changedBookingFields({ ...opened, paymentNote: "x" }, { ...opened, status: "CANCELLED", children: 1 })).toEqual({
      status: "CANCELLED",
      paymentNote: null,
      children: 1,
    });
  });
  it("sends the two breakfast fields together", () => {
    const withBreakfast = { ...opened, breakfastGuests: 2, breakfastRate: 250 };
    expect(changedBookingFields(withBreakfast, { ...withBreakfast, breakfastGuests: 1 })).toEqual({ breakfastGuests: 1, breakfastRate: 250 });
  });
  it("sends a corrected guest detail alone, a cleared one as null", () => {
    const guest = { ...opened, guestName: "Ann", guestEmail: "a@example.com", guestPhone: null };
    expect(changedBookingFields(guest, { ...guest, guestName: "Anne", guestEmail: null })).toEqual({ guestName: "Anne", guestEmail: null });
  });
  it("sends nothing when nothing was changed", () => {
    expect(changedBookingFields(opened, { ...opened })).toEqual({});
  });
});
