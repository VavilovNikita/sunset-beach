// The categories of a menu, in the order the server lists its items (the hotel's own order, MenuCategoryOrder). Every
// screen with a menu takes them from here and sorts nothing itself.
export function categoriesInOrder(items: { category: string }[]): string[] {
  return Array.from(new Set(items.map((i) => i.category)));
}

// A list with one entry moved a place up (-1) or down (1).
export function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

// The admin Menu screen's per-category tabs (~130 items in one list was unusable), one per distinct free-text
// `category` - the same grouping OrderMenuPicker shows staff on the floor.

type MenuCategoryTab = { category: string; count: number };

export function menuCategoryTabs(items: { category: string }[]): MenuCategoryTab[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  return Array.from(counts, ([category, count]) => ({ category, count }));
}

// A requested category that no longer exists (renamed, last item deleted, a stale link) falls
// back to the first tab rather than rendering an empty list that reads as "this menu is empty".
export function resolveSelectedCategory(tabs: MenuCategoryTab[], requested: string | undefined): string | null {
  if (requested !== undefined && tabs.some((t) => t.category === requested)) return requested;
  return tabs[0]?.category ?? null;
}

// Mirrors the backend's MenuService#requireNoNearDuplicateCategory: trimmed, inner whitespace
// collapsed, compared without letter case. "cocktails" next to an existing "Cocktails" would be a
// second tab, so the form offers the existing spelling instead (the server refuses it anyway).
export function normalizeCategory(category: string): string {
  return category.trim().replace(/\s+/g, " ");
}

// The existing category this input would collide with, or null when it is that exact spelling,
// a genuinely new name, or blank.
export function nearDuplicateCategory(input: string, existing: string[]): string | null {
  const normalized = normalizeCategory(input);
  if (!normalized || existing.includes(normalized)) return null;
  const key = normalized.toLowerCase();
  return existing.find((c) => normalizeCategory(c).toLowerCase() === key) ?? null;
}

// The menu page's search box: items whose name contains the text, case and surrounding spaces ignored, across every
// category (a search that only looked inside the open tab would miss the dish the person is thinking of).
export function filterMenuByName<T extends { name: string }>(items: T[], query: string | undefined): T[] {
  const needle = (query ?? "").trim().toLocaleLowerCase();
  if (needle === "") return items;
  return items.filter((item) => item.name.toLocaleLowerCase().includes(needle));
}
