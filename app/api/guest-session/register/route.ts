import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/backend";
import { forwardedIpHeaders } from "@/lib/clientIp";
import { refuseForeignWrite } from "@/lib/sameOrigin";

// POST /guest-auth/register never returns a token (the account isn't usable until verified — see
// that operation's own description) - this route just relays the always-generic message and the
// validation-failure shape unchanged. No cookie to set, unlike /api/guest-session/login|verify.
export async function POST(req: Request) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const body = await req.text();

  const backendRes = await fetch(`${BACKEND_URL}/guest-auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...forwardedIpHeaders(req.headers) },
    body,
    cache: "no-store",
  });

  const data = await backendRes.json().catch(() => null);
  return NextResponse.json(data ?? { error: "Could not register" }, { status: backendRes.status });
}
