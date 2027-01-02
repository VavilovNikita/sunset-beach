import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/session";
import { refuseForeignWrite } from "@/lib/sameOrigin";

export async function POST(req: Request) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
