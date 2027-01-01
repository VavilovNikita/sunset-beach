import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/lib/session";
import { signOutEverywhere } from "@/lib/signOutEverywhere";

export async function POST() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return signOutEverywhere("/auth/sign-out-everywhere", token, (res) =>
    res.cookies.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 })
  );
}
