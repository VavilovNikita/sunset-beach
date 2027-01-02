import { describe, expect, it } from "vitest";
import {
  GUEST_LTV_DEFAULT_LIMIT,
  formatBaht,
  formatBahtOrDash,
  formatPercent,
  formatRate,
  isRangeInverted,
  parseForecastRange,
  parseGuestLtvLimit,
  parseReportRange,
  quickRanges, balanceSide, forecastQuickRanges } from "@/lib/reports";

describe("parseReportRange", () => {
  it("keeps a valid range", () => {
    expect(parseReportRange("2026-08-01", "2026-08-31", "2026-09-28")).toEqual({ from: "2026-08-01", to: "2026-08-31" });
  });

  it("falls back to month-to-date when either end is missing or malformed", () => {
    const monthToDate = { from: "2026-09-01", to: "2026-09-28" };
    expect(parseReportRange(undefined, undefined, "2026-09-28")).toEqual(monthToDate);
    expect(parseReportRange("2026-08-01", undefined, "2026-09-28")).toEqual(monthToDate);
    expect(parseReportRange("2026-02-30", "2026-03-01", "2026-09-28")).toEqual(monthToDate);
  });

  it("keeps an inverted range as given", () => {
    const range = parseReportRange("2026-09-10", "2026-09-01", "2026-09-28");
    expect(range).toEqual({ from: "2026-09-10", to: "2026-09-01" });
    expect(isRangeInverted(range)).toBe(true);
  });

  it("allows a single-night range", () => {
    expect(isRangeInverted({ from: "2026-09-01", to: "2026-09-01" })).toBe(false);
  });
});

describe("parseForecastRange", () => {
  it("looks 30 days ahead from today unless a real range was chosen", () => {
    const ahead = { from: "2026-12-15", to: "2027-01-13" };
    expect(parseForecastRange(undefined, undefined, "2026-12-15")).toEqual(ahead);
    expect(parseForecastRange("2026-13-45", "x", "2026-12-15")).toEqual(ahead);
    expect(parseForecastRange("2026-12-20", "2026-12-25", "2026-12-15")).toEqual({ from: "2026-12-20", to: "2026-12-25" });
  });
});

describe("formatRate", () => {
  it("drops the zeros nobody says", () => {
    expect(formatRate("7.00")).toBe("7%");
    expect(formatRate("7.50")).toBe("7.5%");
  });
});

describe("formatPercent", () => {
  it("shows a null share as a dash, not 0%", () => {
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent("0.00")).toBe("0.00%");
    expect(formatPercent("42.50")).toBe("42.50%");
  });
});

describe("formatBaht", () => {
  it("formats a server decimal string", () => {
    expect(formatBaht("12345.50")).toBe("฿12,345.50");
    expect(formatBaht("0.00")).toBe("฿0");
  });
});

describe("formatBahtOrDash", () => {
  it("shows a null ratio as a dash, not ฿0", () => {
    expect(formatBahtOrDash(null)).toBe("—");
    expect(formatBahtOrDash("0.00")).toBe("฿0");
    expect(formatBahtOrDash("1500.50")).toBe("฿1,500.50");
  });
});

describe("parseGuestLtvLimit", () => {
  it("defaults to the backend's own default of 50", () => {
    expect(GUEST_LTV_DEFAULT_LIMIT).toBe(50);
    expect(parseGuestLtvLimit(undefined)).toBe(50);
  });

  it("keeps an offered limit", () => {
    expect(parseGuestLtvLimit("10")).toBe(10);
    expect(parseGuestLtvLimit("200")).toBe(200);
  });

  it("falls back to the default for anything else", () => {
    expect(parseGuestLtvLimit("0")).toBe(50);
    expect(parseGuestLtvLimit("37")).toBe(50);
    expect(parseGuestLtvLimit("500")).toBe(50);
    expect(parseGuestLtvLimit("abc")).toBe(50);
  });
});

describe("quickRanges", () => {
  const ranges = (today: string) => Object.fromEntries(quickRanges(today).map((q) => [q.label, `${q.range.from}..${q.range.to}`]));

  it("crosses a year and takes whole months", () => {
    expect(ranges("2027-01-02")).toEqual({
      Today: "2027-01-02..2027-01-02",
      "Last 7 days": "2026-12-27..2027-01-02",
      "This month": "2027-01-01..2027-01-31",
      "Last month": "2026-12-01..2026-12-31",
    });
  });

  it("knows February, in a leap year too", () => {
    expect(ranges("2027-02-28")["This month"]).toBe("2027-02-01..2027-02-28");
    expect(ranges("2028-03-31")["Last month"]).toBe("2028-02-01..2028-02-29");
  });
});

describe("forecastQuickRanges", () => {
  it("looks ahead from today, next month whole", () => {
    const of = (today: string) => Object.fromEntries(forecastQuickRanges(today).map((q) => [q.label, q.range]));
    expect(of("2027-01-31")["Next 7 days"]).toEqual({ from: "2027-01-31", to: "2027-02-06" });
    expect(of("2027-01-31")["Next month"]).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(of("2026-12-05")["Next month"]).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(of("2026-12-05")["Next 30 days"]).toEqual({ from: "2026-12-05", to: "2027-01-03" });
  });
});

describe("balanceSide", () => {
  it("is the account's own side, or the other one below zero", () => {
    expect(balanceSide("100.00", "DEBIT")).toBe("Dr");
    expect(balanceSide("-100.00", "DEBIT")).toBe("Cr");
    expect(balanceSide("100.00", "CREDIT")).toBe("Cr");
    expect(balanceSide("-1.00", "CREDIT")).toBe("Dr");
  });
});
