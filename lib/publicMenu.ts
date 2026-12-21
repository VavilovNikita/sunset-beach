// The guest menu as the server reads it. The list page and the dish pages share this one request, so they share its
// cache and can never show different prices.

import { BACKEND_URL } from "@/lib/backend";
import type { MenuItem } from "@/lib/posTypes";

// A new price or photo shows within a minute.
const REVALIDATE_SECONDS = 60;

// null = the menu could not be loaded, which is not the same as a dish that is not on it.
export async function loadPublicMenu(): Promise<MenuItem[] | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/public/menu`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) return null;
    return (await res.json()) as MenuItem[];
  } catch {
    return null;
  }
}
