import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_CONNECTION, jsonInit, requestJson, SIGN_IN_ENDED, withSignInEnded } from "@/lib/requestJson";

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

describe("withSignInEnded", () => {
  it("words a 401 as the end of the sign-in and leaves everything else alone", async () => {
    answer(new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }));
    expect(withSignInEnded(await requestJson("/x", undefined, "Could not save."))).toMatchObject({ ok: false, error: SIGN_IN_ENDED, status: 401 });
    answer(new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }));
    expect(withSignInEnded(await requestJson("/x", undefined, "Could not save."))).toMatchObject({ error: "Forbidden", status: 403 });
    answer(new Response(JSON.stringify({ id: "1" }), { status: 200 }));
    expect(withSignInEnded(await requestJson("/x", undefined, ""))).toEqual({ ok: true, data: { id: "1" }, status: 200 });
  });
});
