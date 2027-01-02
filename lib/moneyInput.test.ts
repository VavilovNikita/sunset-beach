import { describe, expect, it } from "vitest";
import {
  MONEY_CHARACTERS_ERROR,
  MONEY_DECIMALS_ERROR,
  MONEY_FIX_FIRST,
  moneyProblem,
  normalizeMoneyInput,
  parseMoneyInput,
} from "@/lib/moneyInput";

describe("normalizeMoneyInput", () => {
  it("accepts a comma as the decimal separator and always shows a dot", () => {
    expect(normalizeMoneyInput("7000,00")).toBe("7000.00");
    expect(normalizeMoneyInput("7000.50")).toBe("7000.50");
    expect(normalizeMoneyInput("7000,5")).toBe("7000.5");
    expect(normalizeMoneyInput("7000,50")).toBe("7000.50");
    expect(normalizeMoneyInput("0,5")).toBe("0.5");
    expect(normalizeMoneyInput("7000,")).toBe("7000.");
  });
  it("drops spaces", () => {
    expect(normalizeMoneyInput("7 000")).toBe("7000");
    expect(normalizeMoneyInput("")).toBe("");
  });
  it("reads a comma followed by exactly three digits as a thousands separator", () => {
    expect(normalizeMoneyInput("12,345")).toBe("12345");
    expect(normalizeMoneyInput("1,234,567")).toBe("1234567");
    expect(normalizeMoneyInput("1,234,567.50")).toBe("1234567.50");
  });
  it("reads every comma as thousands when there is a point", () => {
    expect(normalizeMoneyInput("12,345.50")).toBe("12345.50");
    expect(normalizeMoneyInput("1,2.5")).toBe("12.5");
  });
  it("does not cut a third decimal: it keeps the figure and reports it", () => {
    expect(parseMoneyInput("12.345")).toEqual({ value: "12.345", error: MONEY_DECIMALS_ERROR });
    expect(parseMoneyInput("7000,5555")).toEqual({ value: "7000.5555", error: MONEY_DECIMALS_ERROR });
    expect(parseMoneyInput("12,345.5")).toEqual({ value: "12345.5", error: null });
    expect(parseMoneyInput("12,345").error).toBeNull();
  });
  it("types in steps without losing the thousands comma", () => {
    for (const [typed, value] of [["12", "12"], ["12,", "12."], ["12,3", "12.3"], ["12,34", "12.34"], ["12,345", "12345"], ["12,345.", "12345."], ["12,345.5", "12345.5"]]) {
      expect(normalizeMoneyInput(typed)).toBe(value);
    }
  });
});

describe("moneyProblem", () => {
  it("names the problem while any amount has too many decimals, and nothing otherwise", () => {
    expect(moneyProblem(["12.345"])).toBe(MONEY_FIX_FIRST);
    expect(moneyProblem(["100", "", undefined, "7000.5", "12.345"])).toBe(MONEY_FIX_FIRST);
    expect(moneyProblem(["100", "", null, "7000.50", "12345"])).toBeNull();
    expect(moneyProblem([])).toBeNull();
  });
});

describe("parseMoneyInput, what is not an amount", () => {
  it("makes a minus, a letter or a second point an error and keeps what was typed", () => {
    for (const typed of ["-500", "500-", "12abc", "1e3", "1.2.3", "−500"]) {
      expect(parseMoneyInput(typed)).toEqual({ value: typed, error: MONEY_CHARACTERS_ERROR });
    }
  });
  it("takes spaces and the baht sign", () => {
    expect(parseMoneyInput("฿ 30 000.50")).toEqual({ value: "30000.50", error: null });
  });
  it("holds the save back while any amount is wrong", () => {
    expect(moneyProblem(["100", "-500"])).toBe(MONEY_FIX_FIRST);
    expect(moneyProblem(["12.345"])).toBe(MONEY_FIX_FIRST);
    expect(moneyProblem(["100", "", null, "7000.50"])).toBeNull();
  });
});
