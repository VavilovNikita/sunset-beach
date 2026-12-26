import { describe, expect, it, vi } from "vitest";
import { loadCurrentShift } from "@/lib/currentShift";
import type { ShiftSummary } from "@/lib/posTypes";

const summary = { id: "s1", totals: { cash: "0.00" } } as unknown as ShiftSummary;
const failed = { ok: false as const, error: "No connection" };

describe("loadCurrentShift", () => {
  it("is the open shift with its totals", async () => {
    expect(await loadCurrentShift(async () => ({ ok: true, data: { id: "s1" } }), async () => ({ ok: true, data: summary }))).toEqual({ state: "open", shift: summary });
  });

  it("is none only when the server says there is none", async () => {
    const full = vi.fn();
    expect(await loadCurrentShift(async () => ({ ok: true, data: null }), full)).toEqual({ state: "none" });
    expect(full).not.toHaveBeenCalled();
  });

  it("is failed - not none - when the server did not answer", async () => {
    expect(await loadCurrentShift(async () => failed, async () => ({ ok: true, data: summary }))).toEqual({ state: "failed", error: "No connection" });
  });

  it("is failed when the totals could not be read, never a shift without them", async () => {
    expect(await loadCurrentShift(async () => ({ ok: true, data: { id: "s1" } }), async () => failed)).toEqual({ state: "failed", error: "No connection" });
  });
});
