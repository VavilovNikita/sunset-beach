import { cookies } from "next/headers";
import { GUEST_SESSION_COOKIE_NAME, guestSessionCookieOptions } from "@/lib/guestSession";
import { signOutEverywhere } from "@/lib/signOutEverywhere";

export async function POST() {
  const token = (await cookies()).get(GUEST_SESSION_COOKIE_NAME)?.value;
  return signOutEverywhere("/guest/sign-out-everywhere", token, (res) =>
    res.cookies.set(GUEST_SESSION_COOKIE_NAME, "", { ...guestSessionCookieOptions(), maxAge: 0 })
  );
}
