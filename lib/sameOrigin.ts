import { NextResponse } from "next/server";

// The session cookie travels with a request another site makes from the visitor's browser in some cases SameSite=Lax leaves
// open (a sibling subdomain is "same-site"). Every browser says where a request comes from in Sec-Fetch-Site; a write that
// did not come from our own pages is refused. No header (curl, an old browser) is let through: it is not a browser being used
// against its owner, and the cookie's own SameSite still holds there.
export function isForeignWrite(method: string, secFetchSite: string | null): boolean {
  return method !== "GET" && method !== "HEAD" && secFetchSite !== null && secFetchSite !== "same-origin";
}

export function refuseForeignWrite(req: Request): NextResponse | null {
  if (!isForeignWrite(req.method, req.headers.get("sec-fetch-site"))) return null;
  return NextResponse.json({ error: "This request did not come from the hotel's own site." }, { status: 403 });
}
