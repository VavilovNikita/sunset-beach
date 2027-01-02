import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/backend";
import { forwardedIpHeaders } from "@/lib/clientIp";
import { refuseForeignWrite } from "@/lib/sameOrigin";

// POST /guest-auth/forgot-password always answers with the same generic message (it never says
// whether the email has an account) - passed through as-is.
export async function POST(req: Request) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const body = await req.text();

  const backendRes = await fetch(`${BACKEND_URL}/guest-auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...forwardedIpHeaders(req.headers) },
    body,
    cache: "no-store",
  });

  const data = await backendRes.json().catch(() => null);
  return NextResponse.json(data ?? { error: "Could not send the reset email" }, { status: backendRes.status });
}
