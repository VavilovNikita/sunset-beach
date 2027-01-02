import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/backend";
import { proxyPath } from "@/lib/proxyPath";
import { SIGN_IN_ENDED } from "@/lib/requestJson";
import { SESSION_COOKIE_NAME } from "@/lib/session";
import { refuseForeignWrite } from "@/lib/sameOrigin";

// Same-origin stand-in for sunset, used by Client Components that need an
// authenticated request (rooms/pricing/availability/bookings/users writes
// and reads — see lib/backend.ts's ADMIN_API_URL for why). Reads the
// httpOnly session cookie server-side and forwards it as `Authorization:
// Bearer <token>`, since browser JS can't read that cookie to do this
// itself.
async function proxy(req: Request, path: string[]) {
  const refused = refuseForeignWrite(req);
  if (refused) return refused;

  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: SIGN_IN_ENDED }, { status: 401 });
  }

  const incomingUrl = new URL(req.url);
  const forwarded = proxyPath(path);
  if (forwarded === null) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const target = `${BACKEND_URL}/${forwarded}${incomingUrl.search}`;

  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);

  const init: RequestInit = { method: req.method, headers, cache: "no-store" };

  if (req.method !== "GET" && req.method !== "HEAD") {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      // Let fetch() set its own multipart Content-Type (with boundary) when
      // handed a FormData body — copying the incoming header would carry
      // over the wrong boundary.
      init.body = await req.formData();
    } else {
      const text = await req.text();
      if (text) {
        init.body = text;
        if (contentType) headers.set("Content-Type", contentType);
      }
    }
  }

  const res = await fetch(target, init);
  const body = await res.arrayBuffer();
  const outHeaders = new Headers({ "Content-Type": res.headers.get("content-type") ?? "application/json" });
  // The headers that say how a file may be treated travel with it: a medical certificate is sent as an
  // attachment, never stored by a cache, never type-sniffed.
  for (const name of ["Content-Disposition", "Cache-Control", "X-Content-Type-Options"]) {
    const value = res.headers.get(name);
    if (value) outHeaders.set(name, value);
  }

  return new NextResponse(body, { status: res.status, headers: outHeaders });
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

export async function PUT(req: Request, props: RouteContext) {
  const params = await props.params;
  return proxy(req, params.path);
}

export async function PATCH(req: Request, props: RouteContext) {
  const params = await props.params;
  return proxy(req, params.path);
}

export async function DELETE(req: Request, props: RouteContext) {
  const params = await props.params;
  return proxy(req, params.path);
}
