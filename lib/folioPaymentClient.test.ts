import { afterEach, describe, expect, it, vi } from "vitest";
import { PAYMENT_NOT_KNOWN, PAYMENT_NOT_RECORDED, landedPayment, recordFolioPayment } from "@/lib/folioPaymentClient";
import type { FolioPayment } from "@/lib/posTypes";

const payment = (id: string, amount: string, method: FolioPayment["method"] = "CASH"): FolioPayment => ({
  id,
  bookingId: "b1",
  method,
  amount,
  kind: "PAYMENT",
  recordedByUserId: "u1",
  createdAt: "2026-12-26T10:00:00.000Z",
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const INPUT = { method: "CASH", amount: "1000" } as const;

afterEach(() => {
  vi.unstubAllGlobals();
});

// What the browser sees, call by call: an answer, or a dropped connection.
function network(...answers: (Response | "drop")[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    calls.push(init?.method ?? "GET");
    const next = answers.shift();
    if (!next || next === "drop") throw new TypeError("Failed to fetch");
    return next;
  });
  return calls;
}

describe("recordFolioPayment when the answer is lost", () => {
  it("is a recorded payment when the booking has it", async () => {
    const calls = network("drop", json(200, [payment("old", "1000.00"), payment("new", "1000.00")]));
    const result = await recordFolioPayment("b1", INPUT, ["old"]);
    expect(result.ok && result.data.id).toBe("new");
    expect(calls).toEqual(["POST", "GET"]); // looked, never sent it a second time
  });

  it("may be tried again when the booking does not have it", async () => {
    network("drop", json(200, [payment("old", "1000.00")]));
    expect(await recordFolioPayment("b1", INPUT, ["old"])).toMatchObject({ ok: false, error: PAYMENT_NOT_RECORDED });
  });

  it("never says try again when it could not look either", async () => {
    network("drop", "drop");
    const result = await recordFolioPayment("b1", INPUT, []);
    expect(result).toMatchObject({ ok: false, error: PAYMENT_NOT_KNOWN });
  });

  it("does not take an earlier payment for this one when the screen never had the list", async () => {
    network("drop", json(200, [payment("old", "1000.00")]));
    expect(await recordFolioPayment("b1", INPUT, null)).toMatchObject({ ok: false, error: PAYMENT_NOT_KNOWN });
  });

  it("looks after a broken gateway too, and keeps the server's own words when nothing was recorded", async () => {
    network(json(502, {}), json(200, [payment("new", "1000.00")]));
    expect((await recordFolioPayment("b1", INPUT, [])).ok).toBe(true);
    network(json(500, { error: "Something went wrong" }), json(200, []));
    expect(await recordFolioPayment("b1", INPUT, [])).toMatchObject({ ok: false, error: "Something went wrong" });
  });

  it("takes a refusal as it is, without a second request", async () => {
    const calls = network(json(409, { error: "More than the balance" }));
    expect(await recordFolioPayment("b1", INPUT, [])).toMatchObject({ ok: false, error: "More than the balance" });
    expect(calls).toEqual(["POST"]);
  });
});

describe("landedPayment", () => {
  it("is not another sum, another method or one already on the screen", () => {
    expect(landedPayment([payment("a", "900.00"), payment("b", "1000.00", "CARD"), payment("c", "1000.00")], ["c"], INPUT)).toBeNull();
  });
});
