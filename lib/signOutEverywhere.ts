import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/backend";

// The server half of "Sign out on all devices", one for both kinds of session. 204 = every token of the person is dead;
// 401 = this one already was. Only then is the cookie cleared. Anything else leaves the person signed in, with the
// reason: a cookie removed here while the other devices stayed signed in would look like success.
export async function signOutEverywhere(
  path: "/auth/sign-out-everywhere" | "/guest/sign-out-everywhere",
  token: string | undefined,
  clearCookie: (res: NextResponse) => void
): Promise<NextResponse> {
  if (token) {
    let status: number;
    try {
      const res = await fetch(`${BACKEND_URL}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      status = res.status;
    } catch {
      status = 503;
    }
    if (status !== 401 && (status < 200 || status > 299)) {
      return NextResponse.json({ error: "Could not sign out on all devices. Try again in a minute." }, { status: 503 });
    }
  }
  const done = NextResponse.json({ success: true });
  clearCookie(done);
  return done;
}
