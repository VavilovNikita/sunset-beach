import { describe, expect, it } from "vitest";
import {
  MONEY_CHARACTERS_ERROR,
  MONEY_DECIMALS_ERROR,
  MONEY_FIX_FIRST,
  STRICT_MONEY_FIX_FIRST,
  moneyProblem,
  normalizeMoneyInput,
  parseMoneyInput,
  parseStrictMoneyInput,
  strictMoneyProblem,
  typingMoneyText,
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
  it("drops spaces, letters and a second decimal point", () => {
    expect(normalizeMoneyInput("7 000")).toBe("7000");
    expect(normalizeMoneyInput("12abc")).toBe("12");
    expect(normalizeMoneyInput("1.2.3")).toBe("1.23");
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
  it("leaves the typed text alone apart from characters a money field never takes", () => {
    expect(typingMoneyText("12,345.50")).toBe("12,345.50");
    expect(typingMoneyText("1 2a")).toBe("12");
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

describe("parseStrictMoneyInput", () => {
  it("makes a minus, a letter or a second point an error and keeps what was typed", () => {
    for (const typed of ["-500", "500-", "12abc", "1e3", "1.2.3", "−500"]) {
      expect(parseStrictMoneyInput(typed)).toEqual({ value: typed, error: MONEY_CHARACTERS_ERROR });
    }
  });
  it("reads an ordinary amount exactly as every other field does, spaces and the baht sign aside", () => {
    for (const typed of ["", "1500", "1500.50", "7000,5", "12,345", "12,345.50", "12.345"]) {
      expect(parseStrictMoneyInput(typed)).toEqual(parseMoneyInput(typed));
    }
    expect(parseStrictMoneyInput("฿ 30 000.50")).toEqual({ value: "30000.50", error: null });
  });
  it("holds the save back while any amount is wrong", () => {
    expect(strictMoneyProblem(["100", "-500"])).toBe(STRICT_MONEY_FIX_FIRST);
    expect(strictMoneyProblem(["12.345"])).toBe(STRICT_MONEY_FIX_FIRST);
    expect(strictMoneyProblem(["100", "", null, "7000.50"])).toBeNull();
  });
});
