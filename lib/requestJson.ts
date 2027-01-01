import { extractApiError } from "@/lib/apiError";

export const NO_CONNECTION = "No connection — check the network and try again.";

// A 401 on a signed-in screen means one thing: the session is over (expired, signed out on all devices, a changed role).
// What was typed is still on the screen, so the sentence says how to keep it. The sign-in forms, whose 401 is "wrong
// password", call requestJson itself and never see this.
export const SIGN_IN_ENDED = "Your sign-in has ended. Sign in again in another tab, then come back here and repeat this.";

export function withSignInEnded<T>(result: JsonResult<T>): JsonResult<T> {
  return !result.ok && result.status === 401 ? { ...result, error: SIGN_IN_ENDED } : result;
}

// `body` on a failure is the parsed error response (null when there was none) - for the few forms that put a field
// error under its field instead of only showing the joined text.
export type JsonResult<T> = { ok: true; data: T; status: number } | { ok: false; error: string; status: number; body?: unknown };

// The one place a browser request is made and its failure put into words: a dropped connection (status 0), a refusal
// with the server's own sentence, or the caller's fallback. It never throws, so no form can stay on "Saving…" for ever
// with nothing on screen - which is what every form that called fetch() by itself did when the network dropped.
// adminRequest, posRequest and the guest clients are this with their own address in front.
export async function requestJson<T>(url: string, init: RequestInit | undefined, fallbackError: string): Promise<JsonResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, error: NO_CONNECTION, status: 0 };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // A body-less success (204) has nothing to parse; only a failure without a body needs the fallback text.
    if (!res.ok) return { ok: false, error: fallbackError, status: res.status, body: null };
  }

  if (!res.ok) return { ok: false, error: extractApiError(body, fallbackError), status: res.status, body };
  return { ok: true, data: body as T, status: res.status };
}

export function jsonInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}
