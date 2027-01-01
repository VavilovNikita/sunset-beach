import type { Metadata } from "next";
import { backendJson } from "@/lib/backendServer";

// The browser-tab title of a page about one record ("Booking - Anna Lee"). Next asks for it beside the page itself; when
// the record can't be read the tab gets the plain word and the page says what went wrong.
export async function recordTitle<T>(path: string, title: (record: T) => string, fallback: string): Promise<Metadata> {
  try {
    return { title: title(await backendJson<T>(path, { auth: true })) };
  } catch {
    return { title: fallback };
  }
}
