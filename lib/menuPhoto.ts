// Pure helpers for menu photos and the guest menu page.

import type { MenuItem } from "@/lib/posTypes";

type PhotoFields = Pick<MenuItem, "imagePath" | "imageCredit" | "imageLicense" | "imageSourceUrl">;

// Any Creative Commons "BY" licence (CC BY, CC BY-SA, ...) requires attribution; CC0, Public Domain, the Unsplash,
// Pexels and Pixabay licences do not, and a photo of the hotel's own has no licence at all.
export function licenseRequiresCredit(license: string | null | undefined): boolean {
  if (!license) return false;
  return /^cc[\s-]*by(?![a-z])/i.test(license.trim());
}

export function isHttpUrl(value: string | null | undefined): value is string {
  return !!value && /^https?:\/\//i.test(value.trim());
}

export type PhotoCredit = { text: string; href: string | null };

// The small credit line under a guest-facing photo - only where the licence requires one.
export function guestPhotoCredit(item: PhotoFields): PhotoCredit | null {
  if (!item.imagePath || !licenseRequiresCredit(item.imageLicense)) return null;
  const credit = (item.imageCredit ?? "").trim();
  const license = (item.imageLicense ?? "").trim();
  return {
    text: credit ? `Photo: ${credit}, ${license}` : `Photo: ${license}`,
    href: isHttpUrl(item.imageSourceUrl) ? item.imageSourceUrl!.trim() : null,
  };
}

// The staff's one-line description of a photo's origin (always shown in the admin).
export function adminPhotoOrigin(item: PhotoFields): string {
  if (!item.imagePath) return "No photo";
  const parts = [item.imageCredit, item.imageLicense].map((p) => (p ?? "").trim()).filter(Boolean);
  return parts.length === 0 ? "The hotel's own photo" : parts.join(" · ");
}

export type GuestMenuSection = { id: string; category: string; items: MenuItem[] };

// The public menu page: food before drinks (the kitchen's categories first, then the bar's), each group by name,
// items by name; a category is placed by the earliest department among its items. Anchors are positional ("cat-0"):
// a category is free text, so it cannot be trusted to make a valid id.
export function groupGuestMenu(items: MenuItem[]): GuestMenuSection[] {
  const rank = (item: MenuItem) => (item.department === "KITCHEN" ? 0 : item.department === "BAR" ? 1 : 2);
  const byCategory = new Map<string, MenuItem[]>();
  for (const item of items) {
    if (item.department === "SPA" || !item.isAvailable) continue;
    byCategory.set(item.category, [...(byCategory.get(item.category) ?? []), item]);
  }
  return Array.from(byCategory, ([category, list]) => ({
    category,
    rank: Math.min(...list.map(rank)),
    items: [...list].sort((a, b) => a.name.localeCompare(b.name)),
  }))
    .sort((a, b) => a.rank - b.rank || a.category.localeCompare(b.category))
    .map((s, i) => ({ id: `cat-${i}`, category: s.category, items: s.items }));
}
