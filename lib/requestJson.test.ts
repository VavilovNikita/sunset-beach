import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_CONNECTION, ORDER_NOT_KNOWN, jsonInit, orderResult, requestJson } from "@/lib/requestJson";

afterEach(() => {
  vi.unstubAllGlobals();
});
const answer = (res: Response | Error) =>
  vi.stubGlobal("fetch", async () => {
    if (res instanceof Error) throw res;
    return res;
  });

describe("requestJson", () => {
  it("never throws: a dropped connection is an answer with status 0", async () => {
    answer(new TypeError("Failed to fetch"));
    expect(await requestJson("/x", undefined, "Could not save.")).toEqual({ ok: false, error: NO_CONNECTION, status: 0 });
  });

  it("shows the server's own sentence, and the caller's when it sent none", async () => {
    answer(new Response(JSON.stringify({ error: "Room 101 is taken" }), { status: 409 }));
    expect(await requestJson("/x", undefined, "Could not save.")).toMatchObject({ ok: false, error: "Room 101 is taken", status: 409 });
    answer(new Response("<html>502</html>", { status: 502 }));
    expect(await requestJson("/x", undefined, "Could not save.")).toMatchObject({ ok: false, error: "Could not save.", status: 502 });
  });

  it("takes a success without a body", async () => {
    answer(new Response(null, { status: 204 }));
    expect(await requestJson("/x", { method: "DELETE" }, "")).toEqual({ ok: true, data: null, status: 204 });
  });
});

describe("jsonInit", () => {
  it("sends no content type when there is nothing to send", () => {
    expect(jsonInit("DELETE")).toEqual({ method: "DELETE", headers: undefined, body: undefined });
    expect(jsonInit("POST", { a: 1 })).toEqual({ method: "POST", headers: { "Content-Type": "application/json" }, body: '{"a":1}' });
  });
});

describe("orderResult", () => {
  it("never tells a guest to send an order again when the answer was lost", () => {
    expect(orderResult({ ok: false, error: NO_CONNECTION, status: 0 })).toMatchObject({ error: ORDER_NOT_KNOWN });
    expect(orderResult({ ok: false, error: "Not available", status: 409 })).toMatchObject({ error: "Not available" });
  });
});
