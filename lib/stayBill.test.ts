import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StayBillSheet from "@/components/admin/StayBillSheet";
import { buildStayBill, guestBookingNumber, roomChargeLabel } from "@/lib/stayBill";
import type { BookingPosOrder, Folio, FolioPayment } from "@/lib/posTypes";
import type { Booking } from "@/lib/types";

const booking = {
  id: "0f8c2b1e-1111-2222-3333-4444abcd1234",
  guestName: "Anna Berg",
  checkIn: "2026-12-03",
  checkOut: "2026-12-07",
  adults: 2,
  children: 0,
  totalPrice: "12000.00",
  segments: [
    { id: "s1", room: { name: "Deluxe" }, roomUnit: { label: "104" }, checkIn: "2026-12-03", checkOut: "2026-12-06", totalPrice: "9000.00" },
    { id: "s2", room: { name: "Villa" }, roomUnit: null, checkIn: "2026-12-06", checkOut: "2026-12-07", totalPrice: "3000.00" },
  ],
} as unknown as Booking;

const folio: Folio = {
  roomTotal: "12000.00",
  earlyDepartureFee: "0.00",
  roomChargesGross: "500.50",
  roomChargesTotal: "0.00",
  folioTotal: "12500.50",
  paidTotal: "12000.00",
  settledOutside: "0.00",
  balanceDue: "500.50",
  amountToMarkPaid: "500.50",
  creditBalance: "0.00",
  overstayNights: 0,
  overstayIncludesTonight: false,
  overstayTotal: "0.00",
  roomChargeCount: 1,
  roomCharged: "12000.00",
  vatRate: "7.00",
  vatIncluded: "817.79",
};

// 18:30Z on the 4th is already the 5th at the hotel.
const order: BookingPosOrder = { orderId: "o1", orderNumber: 1234, amount: "500.50", paidAt: "2026-12-04T18:30:00Z", items: [] };

const payment = (over: Partial<FolioPayment>): FolioPayment => ({
  id: "p1",
  bookingId: booking.id,
  kind: "PAYMENT",
  method: "CASH",
  amount: "13000.00",
  recordedByUserId: "u1",
  createdAt: "2026-12-05T03:00:00Z",
  ...over,
});

describe("buildStayBill", () => {
  it("lists each room with its nights and each order with its number and hotel day", () => {
    const { charges, vatNote } = buildStayBill(booking, folio, [order], []);
    expect(charges.map((c) => [c.label, c.detail, c.amount])).toEqual([
      ["Deluxe, room 104", "3 Dec → 6 Dec 2026, 3 nights", "฿9,000"],
      ["Villa", "6 Dec → 7 Dec 2026, 1 night", "฿3,000"],
      ["Restaurant, bar or spa order #1234", "5 Dec 2026", "฿500.50"],
    ]);
    expect(vatNote).toBe("incl. VAT 7%: ฿817.79");
  });

  it("adds the early departure fee and the overstay as lines of their own", () => {
    const { charges } = buildStayBill(
      booking,
      { ...folio, earlyDepartureFee: "2000.00", overstayNights: 2, overstayTotal: "6000.00" },
      [],
      []
    );
    expect(charges.slice(2).map((c) => [c.label, c.amount])).toEqual([
      ["Early departure (unused nights)", "฿2,000"],
      ["Overstay — 2 nights past check-out", "฿6,000"],
    ]);
  });

  it("says a room the guest does not owe is not charged, with no amount beside it", () => {
    const { charges } = buildStayBill(booking, { ...folio, roomCharged: "0.00" }, [], []);
    expect(charges.every((c) => c.amount === null && c.detail?.endsWith("not charged"))).toBe(true);
  });

  it("a complimentary room is charged at zero, not 'not charged'", () => {
    const free = { ...booking, totalPrice: "0.00", segments: [{ ...booking.segments[0], totalPrice: "0.00" }] };
    expect(buildStayBill(free, { ...folio, roomCharged: "0.00" }, [], []).charges[0].amount).toBe("฿0");
  });

  it("keeps the server's sign on a refund and leaves out a cancelled payment with its cancellation", () => {
    const { payments } = buildStayBill(booking, folio, [], [
      payment({}),
      payment({ id: "p2", method: "CARD", amount: "700.00", cancelled: true }),
      payment({ id: "p3", kind: "CANCELLATION", method: "CARD", amount: "-700.00", cancelsPaymentId: "p2" }),
      payment({ id: "p4", kind: "REFUND", amount: "-1000.00" }),
    ]);
    expect(payments.map((p) => [p.label, p.amount])).toEqual([
      ["Payment, cash", "฿13,000"],
      ["Refund, cash", "−฿1,000"],
    ]);
  });

  it("shows a room paid outside the folio, a credit, and no VAT line at a zero rate", () => {
    const bill = buildStayBill(booking, { ...folio, settledOutside: "12000.00", balanceDue: "0.00", creditBalance: "300.00", vatRate: "0.00" }, [], []);
    expect(bill.payments.map((p) => p.amount)).toEqual(["฿12,000"]);
    expect(bill.totals.map((t) => [t.label, t.amount])).toEqual([["Balance due", "฿0"], ["To be returned to you", "฿300"]]);
    expect(bill.vatNote).toBeNull();
  });
});

describe("the sheet", () => {
  it("carries the guest's booking number, the server's totals and the tax line, and no internal id", () => {
    const html = renderToStaticMarkup(createElement(StayBillSheet, { booking, folio, orders: [order], payments: [], printedOn: "7 Dec 2026" }));
    expect(guestBookingNumber(booking.id)).toBe("#abcd1234");
    for (const text of ["Bill for your stay", "#abcd1234", "฿12,500.50", "Balance due", "This is not a tax invoice."]) expect(html).toContain(text);
    expect(html.replace(/data-bill="[^"]*"/, "")).not.toContain(booking.id);
  });
});

describe("roomChargeLabel", () => {
  const stay = { status: "CONFIRMED", occupancyStatus: "EXPECTED", totalPrice: "3000.00" } as const;
  it("says why the room is not charged, and only then", () => {
    expect(roomChargeLabel(stay, { roomCharged: "3000.00" })).toBe("Room");
    expect(roomChargeLabel({ ...stay, status: "CANCELLED" }, { roomCharged: "0.00" })).toContain("cancelled");
    expect(roomChargeLabel({ ...stay, occupancyStatus: "NO_SHOW" }, { roomCharged: "0.00" })).toContain("no-show");
    expect(roomChargeLabel(stay, { roomCharged: "0.00" })).toContain("nobody arrived");
    expect(roomChargeLabel({ ...stay, totalPrice: "0.00" }, { roomCharged: "0.00" })).toBe("Room");
  });
});
