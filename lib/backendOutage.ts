// A deploy (or a crash) leaves the Java backend unreachable for a short while: connection refused
// while its container restarts, or a 502/503/504 from the proxy in front of it. That is "the system
// is updating", not "you are logged out" and not a bug - callers that used to read a failed
// session lookup as "no session" (and bounce the user to the login page, deleting their cookie)
// must treat it as an outage instead. 500 is deliberately not here: that is the backend answering,
// with a real error (a session lookup is the one exception, see sessionFrom).
export class BackendUnavailableError extends Error {
  constructor(detail?: string) {
    super(detail ? `Backend unavailable: ${detail}` : "Backend unavailable");
  }
}

export function isOutageStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

// fetch() against the backend, with a connection failure or an outage status turned into one
// BackendUnavailableError. Any other response (including 401/500) is returned untouched.
export async function fetchBackend(input: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (e) {
    throw new BackendUnavailableError(e instanceof Error ? e.message : undefined);
  }
  if (isOutageStatus(res.status)) throw new BackendUnavailableError(`status ${res.status}`);
  return res;
}

// The answer to "whose session is this". Only the backend's own refusal (4xx: an expired or revoked
// token) means there is none. A 500 here is the backend up but its database not (a restart of the
// database alone): read as "no session" it deleted the cookie of everybody who touched a page in
// those seconds and signed the whole shift out.
export async function sessionFrom<T>(res: Response): Promise<T | null> {
  if (res.status >= 500) throw new BackendUnavailableError(`session lookup answered ${res.status}`);
  return res.ok ? ((await res.json()) as T) : null;
}

// For a layout that only decorates the page with session state (the public site's Nav): while the
// backend is down, show the page as signed out instead of letting the layout itself throw - an
// error thrown by a layout is not caught by the same segment's error.tsx, so the visitor would get
// Next's bare "Application error" page instead of the "Updating" screen. Anything other than an
// outage is rethrown.
export async function nullDuringOutage<T>(lookup: Promise<T | null>): Promise<T | null> {
  try {
    return await lookup;
  } catch (e) {
    if (e instanceof BackendUnavailableError) return null;
    throw e;
  }
}
