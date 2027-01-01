// Display decisions for one spa appointment on the schedule grid and its panel - kept out of the
// components so they're tested (a wrong label or a cancellation that looks like an ordinary past
// appointment is invisible to a type checker).
import { formatDate } from "@/lib/formatDate";
import type { SpaAppointment, SpaAppointmentStatus } from "@/lib/posTypes";

// The billing door bills every treatment row on the appointment at once (one order line each -
// see lib/spaOrderClient.ts), so the button says how many.
export function billTreatmentsLabel(treatmentCount: number): string {
  return treatmentCount <= 1 ? "Bill treatment" : `Bill ${treatmentCount} treatments`;
}

// A cancelled or no-show block keeps its place on the grid (reception needs to see it happened)
// but must not read as an ordinary appointment that has simply passed. The palette is full, so it
// is told apart by shape - an icon, a dashed outline and hatching - not by a new colour.
type SpaBlockMark = { icon: string; label: string };

export function spaBlockMark(status: SpaAppointmentStatus): SpaBlockMark | null {
  if (status === "CANCELLED") return { icon: "✕", label: "Cancelled" };
  if (status === "NO_SHOW") return { icon: "⊘", label: "No-show" };
  return null;
}

const STATUS_WORDS: Record<SpaAppointmentStatus, string> = {
  BOOKED: "Booked",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
};

// The block's hover text: everything the narrow block itself may have to truncate.
export function spaBlockTitle(
  a: Pick<SpaAppointment, "guestName" | "roomUnitLabel" | "treatments" | "status" | "cancelReason">
): string {
  const parts = [a.guestName];
  if (a.roomUnitLabel) parts.push(`Room ${a.roomUnitLabel}`);
  parts.push(a.treatments.map((t) => t.treatmentName).join(", "));
  parts.push(a.status === "CANCELLED" && a.cancelReason ? `Cancelled: ${a.cancelReason}` : STATUS_WORDS[a.status]);
  return parts.join(" · ");
}

// The hotel's wall clock (Asia/Bangkok) as a date key and minutes since midnight - appointment
// date/startTime are hotel-local strings, so "now" must be read in the same zone, never the
// browser's.
function hotelNow(now: Date): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

// Still BOOKED after its end time: the treatment either happened and nobody marked it completed
// (so it isn't billed-checked) or the guest never came. Reception used to see an ordinary "Booked"
// block hours later; this is the nudge to settle it. Derived on screen, never stored.
export function isSpaOverdue(a: Pick<SpaAppointment, "status" | "date" | "startTime" | "durationMinutes">, now: Date): boolean {
  if (a.status !== "BOOKED") return false;
  const [h, m] = a.startTime.split(":").map(Number);
  const endMinutes = h * 60 + m + a.durationMinutes;
  const current = hotelNow(now);
  if (current.date !== a.date) return current.date > a.date;
  return current.minutes >= endMinutes;
}

// A start time already behind the hotel's clock. The server refuses one (400): a treatment never
// starts in the past, but the slot that is under way can still be booked - it is 10:20 and the 10:00
// slot is open. Pass the grid (opening time + slot length) to get that rule; without it the check
// is the bare clock.
export type SpaSlotGrid = { openingTime: string; slotMinutes: number };

export function isSpaStartInPast(date: string, startTime: string, now: Date, grid?: SpaSlotGrid): boolean {
  const [h, m] = startTime.split(":").map(Number);
  const current = hotelNow(now);
  if (current.date !== date) return current.date > date;
  let nowMinutes = current.minutes;
  if (grid) {
    const [oh, om] = grid.openingTime.split(":").map(Number);
    const opening = oh * 60 + om;
    if (nowMinutes >= opening) nowMinutes = opening + Math.floor((nowMinutes - opening) / grid.slotMinutes) * grid.slotMinutes;
  }
  return h * 60 + m < nowMinutes;
}

// What the panel offers for the linked order, decided from the order's status (read separately by
// the panel; null until it has loaded or if it couldn't be read - the server still enforces both).
//  - "Remove" on a treatment is gone once the order is PAID: a paid treatment is refunded through
//    the order, not deleted from the appointment (the server answers 409 to it as well).
//  - A completed appointment whose order lacks some of its treatments can have them added to that
//    same order in one click - but only while the order can still take lines.
export function canRemoveTreatmentFrom(orderStatus: string | null | undefined): boolean {
  return orderStatus !== "PAID";
}

export function canAddMissingToOrder(
  a: Pick<SpaAppointment, "status" | "missingTreatmentNames">,
  orderStatus: string | null | undefined
): boolean {
  return a.status === "COMPLETED" && a.missingTreatmentNames.length > 0 && (orderStatus === "OPEN" || orderStatus === "SENT");
}

export function addMissingLabel(missingCount: number): string {
  return missingCount === 1 ? "Add it to the order" : `Add ${missingCount} treatments to the order`;
}

// How an appointment ended can be said only once it has begun (the server refuses it earlier). null = it has; otherwise
// why the two buttons are off.
export function spaNotStartedNote(a: Pick<SpaAppointment, "date" | "startTime">, now: Date): string | null {
  const [h, m] = a.startTime.split(":").map(Number);
  const current = hotelNow(now);
  const started = current.date === a.date ? current.minutes >= h * 60 + m : current.date > a.date;
  return started ? null : `Complete and No-show open when it starts: ${formatDate(a.date)}, ${a.startTime}.`;
}

// What cancelling an appointment (or marking it a no-show) does to its bill, said before the button is pressed. null
// when it has none. `order` is the linked order as the panel read it - null while that hasn't answered.
export function spaEndingBillNote(
  paidOrderNumber: number | null | undefined,
  orderId: string | null,
  order: { status: string; number: number } | null
): { paid: boolean; text: string } | null {
  const paidNumber = paidOrderNumber ?? (order?.status === "PAID" ? order.number : null);
  if (paidNumber !== null) return { paid: true, text: `Already paid on order #${paidNumber} — refund it there. It stays charged until then.` };
  if (!orderId || order?.status === "CANCELLED") return null;
  if (order) return { paid: false, text: `Its unpaid treatments will be taken off order #${order.number}.` };
  return { paid: false, text: "Its unpaid treatments will be taken off the order. Anything already paid stays charged and is refunded on the order." };
}
