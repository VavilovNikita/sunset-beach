import { formatBaht } from "@/lib/money";
import { folioMethodLabel } from "@/lib/folioEntries";
import { formatDate, formatDateRange, formatTimestampDate } from "@/lib/formatDate";
import { getNights } from "@/lib/bookings";
import { orderNumberLabel } from "@/lib/posOrders";
import { overstayFolioLabel } from "@/lib/overstay";
import { formatRate } from "@/lib/reports";
import type { BookingPosOrder, Folio, FolioPayment } from "@/lib/posTypes";
import type { Booking } from "@/lib/types";

// What the guest's printed bill says (/admin/bookings/{id}/bill). Pure, tested in stayBill.test.ts. Every amount is the
// server's string, only formatted: nothing is added up here - the totals are the folio's own.

// The booking number as the guest sees it on the site and in emails.
export function guestBookingNumber(bookingId: string): string {
  return `#${bookingId.slice(-8)}`;
}

export type BillLine = { key: string; label: string; detail?: string; amount: string | null };

export type StayBill = { charges: BillLine[]; payments: BillLine[]; totals: BillLine[]; vatNote: string | null };

const isZero = (amount: string) => Number(amount) === 0;

// The folio's own room line, said the same way: why the room is not charged, when the server counts it as zero.
export function roomChargeLabel(booking: Pick<Booking, "status" | "occupancyStatus" | "totalPrice">, folio: Pick<Folio, "roomCharged">): string {
  if (booking.status === "CANCELLED") return "Room (cancelled — not charged)";
  if (!isZero(folio.roomCharged) || isZero(booking.totalPrice)) return "Room";
  return booking.occupancyStatus === "NO_SHOW" ? "Room (no-show — not charged)" : "Room (nobody arrived — not charged)";
}

export function buildStayBill(
  booking: Pick<Booking, "segments" | "totalPrice">,
  folio: Folio,
  orders: BookingPosOrder[],
  payments: FolioPayment[]
): StayBill {
  // A cancelled booking, a no-show and a stay nobody arrived for owe no room: the server counts it as zero.
  const roomNotCharged = isZero(folio.roomCharged) && !isZero(booking.totalPrice);
  const charges: BillLine[] = booking.segments.map((segment) => {
    const nights = getNights(segment.checkIn, segment.checkOut).length;
    return {
      key: segment.id,
      label: segment.roomUnit ? `${segment.room.name}, room ${segment.roomUnit.label}` : segment.room.name,
      detail: `${formatDateRange(segment.checkIn, segment.checkOut)}, ${nights} ${nights === 1 ? "night" : "nights"}${
        roomNotCharged ? " - not charged" : ""
      }`,
      amount: roomNotCharged ? null : formatBaht(segment.totalPrice),
    };
  });
  if (!roomNotCharged && !isZero(folio.earlyDepartureFee)) {
    charges.push({ key: "early", label: "Early departure (unused nights)", amount: formatBaht(folio.earlyDepartureFee) });
  }
  if (folio.overstayNights > 0) {
    charges.push({ key: "overstay", label: overstayFolioLabel(folio.overstayNights), amount: formatBaht(folio.overstayTotal) });
  }
  for (const order of orders) {
    charges.push({
      key: order.orderId,
      label: `Restaurant, bar or spa order ${orderNumberLabel({ number: order.orderNumber })}`,
      detail: formatTimestampDate(order.paidAt),
      amount: formatBaht(order.amount),
    });
  }

  // A cancelled payment and the row that cancels it are both left out: together they are nothing, and the folio's own
  // total of payments leaves them out the same way.
  const paid: BillLine[] = payments
    .filter((p) => p.kind !== "CANCELLATION" && p.cancelled !== true)
    .map((p) => ({
      key: p.id,
      label: `${p.kind === "REFUND" ? "Refund" : "Payment"}, ${folioMethodLabel(p.method)}`,
      detail: formatTimestampDate(p.createdAt),
      amount: formatBaht(p.amount),
    }));
  if (Number(folio.settledOutside) > 0) {
    paid.push({ key: "outside", label: "Room, paid in advance or by transfer", amount: formatBaht(folio.settledOutside) });
  }

  const totals: BillLine[] = [{ key: "balance", label: "Balance due", amount: formatBaht(folio.balanceDue) }];
  if (Number(folio.creditBalance) > 0) {
    totals.push({ key: "credit", label: "To be returned to you", amount: formatBaht(folio.creditBalance) });
  }
  return {
    charges,
    payments: paid,
    totals,
    vatNote: isZero(folio.vatRate) ? null : `incl. VAT ${formatRate(folio.vatRate)}: ${formatBaht(folio.vatIncluded)}`,
  };
}

// "3 Dec 2026 to 7 Dec 2026"
export function billStayText(booking: Pick<Booking, "checkIn" | "checkOut">): string {
  return `${formatDate(booking.checkIn)} to ${formatDate(booking.checkOut)}`;
}
