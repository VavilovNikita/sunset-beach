import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/backend";
import { REQUEST_KEY_HEADER } from "@/lib/guestRequest";
import { proxyPath } from "@/lib/proxyPath";
import { GUEST_SESSION_COOKIE_NAME } from "@/lib/guestSession";
import { refuseForeignWrite } from "@/lib/sameOrigin";

// Guest-account analogue of /api/admin-proxy - reads the httpOnly guest-session cookie
// server-side and forwards it as `Authorization: Bearer <token>` to sunset's /guest/** routes,
// since browser JS can't read that cookie to do this itself. PATCH /guest/password is still the
// one exception that needs its own dedicated route rather than going through here - it rotates
// `tokenVersion` server-side, so the response has to rewrite the httpOnly cookie with the fresh
// token, something a generic pass-through can't do (see /api/guest-session/change-password's own
// comment). POST is otherwise a plain pass-through like GET: room-service ordering
// (POST /guest/orders, POST /guest/orders/{id}/items) never rotates the token, so there's nothing
// for this proxy to rewrite - the body is just forwarded through, same as the response.
async function proxy(req: Request, path: string[]) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const store = await cookies();
  const token = store.get(GUEST_SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const incomingUrl = new URL(req.url);
  const forwarded = proxyPath(path);
  if (forwarded === null) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const target = `${BACKEND_URL}/guest/${forwarded}${incomingUrl.search}`;

  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  if (hasBody) headers.set("Content-Type", req.headers.get("content-type") ?? "application/json");
  const requestKey = req.headers.get(REQUEST_KEY_HEADER);
  if (requestKey) headers.set(REQUEST_KEY_HEADER, requestKey);

  const res = await fetch(target, {
    method: req.method,
    headers,
    body: hasBody ? await req.text() : undefined,
    cache: "no-store",
  });
  const body = await res.arrayBuffer();
  return new NextResponse(body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") ?? "application/json" },
  });
}

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(req: Request, props: RouteContext) {
  const params = await props.params;
  return proxy(req, params.path);
}

export async function POST(req: Request, props: RouteContext) {
  const params = await props.params;
  return proxy(req, params.path);
}
