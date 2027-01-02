import { cookies } from "next/headers";
import { GUEST_SESSION_COOKIE_NAME, guestSessionCookieOptions } from "@/lib/guestSession";
import { signOutEverywhere } from "@/lib/signOutEverywhere";
import { refuseForeignWrite } from "@/lib/sameOrigin";

export async function POST(req: Request) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const token = (await cookies()).get(GUEST_SESSION_COOKIE_NAME)?.value;
  return signOutEverywhere("/guest/sign-out-everywhere", token, (res) =>
    res.cookies.set(GUEST_SESSION_COOKIE_NAME, "", { ...guestSessionCookieOptions(), maxAge: 0 })
  );
}
