import { addDaysUTC, parseDateKey, toDateKey } from "@/lib/bookings";
import type { MenuDepartment } from "@/lib/posTypes";
import type { JournalEntry, MarketSegment, RevenueStatisticRow } from "@/lib/types";
import { formatBaht } from "@/lib/money";

// Display helpers for the reports page. Pure, so they're tested in reports.test.ts.

export type ReportRange = { from: string; to: string };

// A YYYY-MM-DD that is a real calendar day, or null. "2026-13-45" has the right shape and is not a date.
export function validDateKey(param: string | undefined): string | null {
  if (!param) return null;
  try {
    parseDateKey(param);
    return param;
  } catch {
    return null;
  }
}

// The ?from=&to= query params. Either one missing or malformed (a hand-edited URL) falls back to
// the default range: the 1st of the hotel's current month through today. today is the hotel-local
// date key (hotelDateKey), passed in so this stays pure. from after to is kept as given - the
// page reports that itself rather than silently swapping the dates.
export function parseReportRange(from: string | undefined, to: string | undefined, today: string): ReportRange {
  const validFrom = validDateKey(from);
  const validTo = validDateKey(to);
  if (validFrom && validTo) return { from: validFrom, to: validTo };
  return { from: `${today.slice(0, 8)}01`, to: today };
}

// The forecast looks ahead, so without a chosen range it starts today and covers 30 days.
const FORECAST_DEFAULT_DAYS = 30;

export function parseForecastRange(from: string | undefined, to: string | undefined, today: string): ReportRange {
  const validFrom = validDateKey(from);
  const validTo = validDateKey(to);
  if (validFrom && validTo) return { from: validFrom, to: validTo };
  return { from: today, to: toDateKey(addDaysUTC(parseDateKey(today), FORECAST_DEFAULT_DAYS - 1)) };
}

// A forecast is asked about what is ahead.
export function forecastQuickRanges(today: string): { label: string; range: ReportRange }[] {
  const ahead = (days: number) => toDateKey(addDaysUTC(parseDateKey(today), days - 1));
  const nextFrom = `${toDateKey(addDaysUTC(parseDateKey(`${today.slice(0, 8)}01`), 31)).slice(0, 8)}01`;
  const afterNext = `${toDateKey(addDaysUTC(parseDateKey(nextFrom), 31)).slice(0, 8)}01`;
  return [
    { label: "Next 7 days", range: { from: today, to: ahead(7) } },
    { label: "Next 30 days", range: { from: today, to: ahead(30) } },
    { label: "Next month", range: { from: nextFrom, to: toDateKey(addDaysUTC(parseDateKey(afterNext), -1)) } },
  ];
}

// The periods asked for every day, one press instead of two date fields. Whole months, so "This month" of a report
// that also looks ahead (arrivals, forecast) does not stop at today.
export function quickRanges(today: string): { label: string; range: ReportRange }[] {
  const monthStart = (key: string) => `${key.slice(0, 8)}01`;
  const thisFrom = monthStart(today);
  const nextFrom = monthStart(toDateKey(addDaysUTC(parseDateKey(thisFrom), 31)));
  const lastTo = toDateKey(addDaysUTC(parseDateKey(thisFrom), -1));
  return [
    { label: "Today", range: { from: today, to: today } },
    { label: "Last 7 days", range: { from: toDateKey(addDaysUTC(parseDateKey(today), -6)), to: today } },
    { label: "This month", range: { from: thisFrom, to: toDateKey(addDaysUTC(parseDateKey(nextFrom), -1)) } },
    { label: "Last month", range: { from: monthStart(lastTo), to: lastTo } },
  ];
}

// Both are YYYY-MM-DD, so string order is date order.
export function isRangeInverted(range: ReportRange): boolean {
  return range.from > range.to;
}

// The server gives an account's balance on its normal side, so one below zero stands on the other.
export function balanceSide(balance: string, normal: "DEBIT" | "CREDIT"): "Dr" | "Cr" {
  return (normal === "DEBIT") !== balance.startsWith("-") ? "Dr" : "Cr";
}

// The server sends a share as a two-decimal string, or null when the total is zero - a share of
// nothing is undefined, not 0%.
export function formatPercent(percent: string | null): string {
  return percent === null ? "—" : `${percent}%`;
}

// Money is a server-computed decimal string; this only formats it, same as the night-audit page.
export { formatBaht };

// A ratio (ADR, RevPAR) is null when its denominator is zero - nothing sold or nothing
// available - which is "no figure", not ฿0.
export function formatBahtOrDash(amount: string | null): string {
  return amount === null ? "—" : formatBaht(amount);
}

// GET /reports/guest-ltv's own default (openapi.yaml: limit default 50, 1-200). The selector
// offers these; a ?limit= that isn't one of them (a hand-edited URL) falls back to the default.
export const GUEST_LTV_DEFAULT_LIMIT = 50;
export const GUEST_LTV_LIMIT_OPTIONS = [10, 25, 50, 100, 200] as const;

export function parseGuestLtvLimit(param: string | undefined): number {
  const limit = Number(param);
  return (GUEST_LTV_LIMIT_OPTIONS as readonly number[]).includes(limit) ? limit : GUEST_LTV_DEFAULT_LIMIT;
}

// Sales-mix rows are about what sold, not ticket routing, so SPA is just "Spa" here rather than
// lib/posOrders.ts's "Spa (no ticket)".
export const SALES_MIX_DEPARTMENT_LABELS: Record<MenuDepartment, string> = {
  KITCHEN: "Kitchen",
  BAR: "Bar",
  SPA: "Spa",
};

export const MARKET_SEGMENT_LABELS: Record<MarketSegment, string> = {
  COM: "Complimentary",
  DIR: "Direct",
  HFO: "House use",
  OTA: "Online travel agents",
  OTH: "Other / not recorded",
  WLK: "Walk-in",
};

export const REVENUE_CODE_LABELS: Record<NonNullable<RevenueStatisticRow["code"]>, string> = {
  ROOM: "Rooms",
  FNB: "Food and drinks",
  SPA: "Spa",
};

// "7.00" -> "7%", "7.50" -> "7.5%": the server's VAT rate as people say it.
export function formatRate(rate: string): string {
  return `${Number(rate)}%`;
}

export const LEDGER_SOURCE_LABELS: Record<JournalEntry["sourceType"], string> = {
  BOOKING: "Room",
  POS_ORDER: "Order",
  FOLIO_PAYMENT: "Folio payment",
  MANUAL: "Manual entry",
  OVERSTAY: "Overstay night",
};

// A year of entries is thousands of rows; the page draws this many and says so.
export const LEDGER_MAX_ENTRIES = 500;
