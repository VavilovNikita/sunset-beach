import { NextResponse } from "next/server";
import { GUEST_SESSION_COOKIE_NAME, guestSessionCookieOptions } from "@/lib/guestSession";
import { refuseForeignWrite } from "@/lib/sameOrigin";

export async function POST(req: Request) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const res = NextResponse.json({ success: true });
  res.cookies.set(GUEST_SESSION_COOKIE_NAME, "", { ...guestSessionCookieOptions(), maxAge: 0 });
  return res;
}
