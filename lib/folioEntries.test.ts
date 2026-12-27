import { describe, expect, it } from "vitest";
import { folioEntryLabel, mayCancelEntry, reasonProblem } from "@/lib/folioEntries";
import type { FolioPayment } from "@/lib/posTypes";

const entry = (over: Partial<FolioPayment>): FolioPayment => ({
  id: "p1",
  bookingId: "b1",
  kind: "PAYMENT",
  method: "CASH",
  amount: "700.00",
  recordedByUserId: "u1",
  createdAt: "2026-12-27T10:00:00Z",
  ...over,
});

describe("folioEntryLabel", () => {
  it("says what the line is", () => {
    expect(folioEntryLabel(entry({}))).toBe("CASH");
    expect(folioEntryLabel(entry({ kind: "REFUND", amount: "-700.00" }))).toBe("Refund · CASH");
    expect(folioEntryLabel(entry({ kind: "CANCELLATION", amount: "-700.00" }))).toBe("Cancelled payment · CASH");
    expect(folioEntryLabel(entry({ kind: "CANCELLATION", amount: "700.00" }))).toBe("Cancelled refund · CASH");
  });
});

describe("mayCancelEntry", () => {
  it("offers it to an administrator, once, and never on a cancellation", () => {
    expect(mayCancelEntry(entry({}), true)).toBe(true);
    expect(mayCancelEntry(entry({ kind: "REFUND" }), true)).toBe(true);
    expect(mayCancelEntry(entry({}), false)).toBe(false);
    expect(mayCancelEntry(entry({ cancelled: true }), true)).toBe(false);
    expect(mayCancelEntry(entry({ kind: "CANCELLATION" }), true)).toBe(false);
  });
});

describe("reasonProblem", () => {
  it("asks for a reason of a sensible length", () => {
    expect(reasonProblem("  ")).toBe("Write a reason.");
    expect(reasonProblem("Typed 7000 instead of 700")).toBeNull();
    expect(reasonProblem("x".repeat(301))).toBe("At most 300 characters.");
  });
});
