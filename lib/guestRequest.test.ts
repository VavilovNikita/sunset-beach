import { describe, expect, it } from "vitest";
import { BOOKING_ANSWER_LOST, createRequestKeys, sendOnce } from "@/lib/guestRequest";
import type { JsonResult } from "@/lib/requestJson";

const lost: JsonResult<string> = { ok: false, error: "x", status: 0 };
const ok: JsonResult<string> = { ok: true, data: "made", status: 201 };
const noWait = async () => {};

function counting() {
  let n = 0;
  return createRequestKeys(() => `key-${++n}`);
}

async function run(keys: ReturnType<typeof counting>, request: string, answers: JsonResult<string>[]) {
  const sent: string[] = [];
  const result = await sendOnce(keys, request, async (key) => { sent.push(key); return answers[sent.length - 1]; }, BOOKING_ANSWER_LOST, noWait);
  return { sent, result };
}

describe("sendOnce", () => {
  it("repeats a lost request by itself with the same key", async () => {
    const { sent, result } = await run(counting(), "a", [lost, ok]);
    expect(sent).toEqual(["key-1", "key-1"]);
    expect(result).toEqual(ok);
  });

  it("repeats after a server error, and then shows that error's text", async () => {
    const failed: JsonResult<string> = { ok: false, error: "Something went wrong.", status: 500 };
    const { sent, result } = await run(counting(), "a", [failed, failed]);
    expect(sent).toEqual(["key-1", "key-1"]);
    expect(result).toEqual(failed);
  });

  it("keeps the key for the guest's own next press, and says it is safe to press", async () => {
    const keys = counting();
    const first = await run(keys, "a", [lost, { ok: false, error: "x", status: 504 }]);
    expect(first.result).toMatchObject({ ok: false, error: BOOKING_ANSWER_LOST });
    expect((await run(keys, "a", [ok])).sent).toEqual(["key-1"]);
  });

  it("gives the same dish ordered again, and a different request, a new key", async () => {
    const keys = counting();
    await run(keys, "a", [ok]);
    expect((await run(keys, "a", [ok])).sent).toEqual(["key-2"]);
    expect((await run(keys, "b", [ok])).sent).toEqual(["key-3"]);
  });

  it("does not repeat a refusal, and shows the server's own words", async () => {
    const refusal: JsonResult<string> = { ok: false, error: "Selected dates are no longer available", status: 409 };
    const { sent, result } = await run(counting(), "a", [refusal]);
    expect(sent).toHaveLength(1);
    expect(result).toEqual(refusal);
  });
});

describe("createRequestKeys", () => {
  it("makes a key the server accepts", () => {
    expect(createRequestKeys().keyFor("a")).toMatch(/^[A-Za-z0-9-]{16,64}$/);
  });
});
