import type { JsonResult } from "@/lib/requestJson";

// A guest's booking or order is sent with an Idempotency-Key: the server carries a key out once and answers a repeat
// with what the first one made. So a request whose answer was lost can be sent again without a second booking or dish.
export const REQUEST_KEY_HEADER = "Idempotency-Key";

export type RequestKeys = { keyFor: (request: string) => string; done: (request: string) => void };

// One key per different request (its body as text), the same one until that request is known to have gone through.
// After that the same dish again is a new order and gets a new key.
export function createRequestKeys(newKey: () => string = randomKey): RequestKeys {
  const waiting = new Map<string, string>();
  return {
    keyFor(request) {
      const key = waiting.get(request) ?? newKey();
      waiting.set(request, key);
      return key;
    },
    done(request) {
      waiting.delete(request);
    },
  };
}

// crypto.randomUUID exists only on https and localhost; getRandomValues everywhere.
function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

// No answer (0), or a gateway's word that it got none from the server: the request may have been carried out.
export function answerLost(status: number): boolean {
  return status === 0 || status === 502 || status === 503 || status === 504;
}

const RETRY_AFTER_MS = 1500;

// Sends, and once more by itself when no usable answer came (a 5xx too: our own proxy answers 500 when the server drops
// the connection) - with the same key, so it can't be done twice.
export async function sendOnce<T>(
  keys: RequestKeys,
  request: string,
  send: (key: string) => Promise<JsonResult<T>>,
  lostText: string,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<JsonResult<T>> {
  const key = keys.keyFor(request);
  let result = await send(key);
  if (!result.ok && (result.status === 0 || result.status >= 500)) {
    await wait(RETRY_AFTER_MS);
    result = await send(key);
  }
  if (result.ok) {
    keys.done(request);
    return result;
  }
  return answerLost(result.status) ? { ...result, error: lostText } : result;
}

export const ORDER_ANSWER_LOST = "No connection. Check the network, then send the same order again — it won't be doubled.";
export const BOOKING_ANSWER_LOST = "No connection. Check the network, then send the request again — it won't be booked twice.";
