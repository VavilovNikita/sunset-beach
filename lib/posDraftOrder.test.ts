import { describe, expect, it } from "vitest";
import { draftOrderBody, draftOrderHref, parseDraftTarget, tableTakenQuestion } from "@/lib/posDraftOrder";

describe("draftOrderHref / parseDraftTarget", () => {
  it("round-trips a table", () => {
    expect(draftOrderHref("/pos/orders", { tableId: "t1" })).toBe("/pos/orders/new?tableId=t1");
    expect(parseDraftTarget({ tableId: "t1" })).toEqual({ tableId: "t1", guestName: null });
  });

  it("round-trips a walk-up ticket name, trimmed", () => {
    expect(draftOrderHref("/admin/pos/orders", { guestName: "  Anna  " })).toBe("/admin/pos/orders/new?guestName=Anna");
    expect(parseDraftTarget({ guestName: "  Anna " })).toEqual({ tableId: null, guestName: "Anna" });
  });

  it("an unnamed, table-less ticket is just /new", () => {
    expect(draftOrderHref("/pos/orders", {})).toBe("/pos/orders/new");
    expect(parseDraftTarget({ guestName: "   " })).toEqual({ tableId: null, guestName: null });
  });
});

describe("draftOrderBody", () => {
  it("creates the order with its first line in the same request", () => {
    expect(draftOrderBody({ tableId: "t1", guestName: null }, { menuItemId: "m1", quantity: 2, note: "" })).toEqual({
      tableId: "t1",
      onlyIfTableFree: true,
      items: [{ menuItemId: "m1", quantity: 2, note: null }],
    });
  });
  it("asks for a free table unless a separate bill was chosen, and never without a table", () => {
    const item = { menuItemId: "m1", quantity: 1 };
    expect(draftOrderBody({ tableId: "t1", guestName: null }, item, true)).toMatchObject({ onlyIfTableFree: false });
    expect(draftOrderBody({ tableId: null, guestName: "Anna" }, item)).not.toHaveProperty("onlyIfTableFree");
  });
});

describe("tableTakenQuestion", () => {
  it("names the table, the order and the guest", () => {
    expect(tableTakenQuestion("P1", [{ number: 30, guestName: "Anna" }])).toBe(
      "Table P1 already has order #30 (Anna) — open it, or start a separate bill?"
    );
    expect(tableTakenQuestion(null, [{ number: 30, guestName: null }, { number: 31, guestName: null }])).toBe(
      "This table already has orders #30, #31 — open one, or start a separate bill?"
    );
  });
});
