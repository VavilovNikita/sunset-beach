import { afterEach, describe, expect, it, vi } from "vitest";
import { addOrderItem, createOrderWithItem } from "@/lib/pos/ordersClient";
import { ITEM_NOT_KNOWN, TICKET_NOT_KNOWN } from "@/lib/pos/lostWrite";
import type { Order } from "@/lib/posTypes";

const line = (menuItemId: string, quantity = 1) => ({ id: `l-${menuItemId}`, orderId: "o", menuItemId, quantity, unitPrice: "100.00", note: null, createdAt: "", sentAt: null });
const order = (id: string, items: ReturnType<typeof line>[], over: Partial<Order> = {}) => ({ id, tableId: "t1", guestName: null, status: "OPEN", items, ...over }) as unknown as Order;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const PAD_THAI = { menuItemId: "m1", quantity: 1 };

afterEach(() => {
  vi.unstubAllGlobals();
});

function network(...answers: (Response | "drop")[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url.replace(/^.*admin-proxy/, "")}`);
    const next = answers.shift();
    if (!next || next === "drop") throw new TypeError("Failed to fetch");
    return next;
  });
  return calls;
}

describe("starting a ticket when the answer is lost", () => {
  const table = { tableId: "t1", guestName: null };

  it("carries on with the ticket that was started, without starting another", async () => {
    const calls = network("drop", json(200, [order("other", [line("m1"), line("m2")]), order("mine", [line("m1")])]));
    const r = await createOrderWithItem(table, PAD_THAI);
    expect(r.ok && r.data.id).toBe("mine");
    expect(calls).toEqual(["POST /orders", "GET /orders?status=OPEN&tableId=t1"]);
  });

  it("may be tried again when the table has no such ticket", async () => {
    network("drop", json(200, []));
    expect(await createOrderWithItem(table, PAD_THAI)).toMatchObject({ ok: false, error: expect.stringContaining("try again") });
  });

  it("says it isn't known when it can't look, and never guesses a ticket with no table and no name", async () => {
    network("drop", "drop");
    expect(await createOrderWithItem(table, PAD_THAI)).toMatchObject({ ok: false, error: TICKET_NOT_KNOWN });
    const calls = network("drop");
    expect(await createOrderWithItem({ tableId: null, guestName: null }, PAD_THAI)).toMatchObject({ ok: false, error: TICKET_NOT_KNOWN });
    expect(calls).toHaveLength(1);
  });
});

describe("adding an item when the answer is lost", () => {
  it("is added when the ticket has more of it than before", async () => {
    network("drop", json(200, order("o", [line("m1", 3)])));
    const r = await addOrderItem("o", PAD_THAI, 2);
    expect(r.ok && r.data.items[0].quantity).toBe(3);
  });

  it("may be tried again when the ticket is as it was", async () => {
    network("drop", json(200, order("o", [line("m1", 2)])));
    expect((await addOrderItem("o", PAD_THAI, 2)).ok).toBe(false);
  });

  it("says it isn't known when the ticket can't be read either", async () => {
    network("drop", "drop");
    expect(await addOrderItem("o", PAD_THAI, 0)).toMatchObject({ ok: false, error: ITEM_NOT_KNOWN });
  });

  it("takes a refusal as it is", async () => {
    const calls = network(json(409, { error: "This order is already paid" }));
    expect(await addOrderItem("o", PAD_THAI, 0)).toMatchObject({ ok: false, error: "This order is already paid" });
    expect(calls).toHaveLength(1);
  });
});
