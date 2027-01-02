import { describe, expect, it } from "vitest";
import { menuCategoryTabs, moved, nearDuplicateCategory, normalizeCategory, resolveSelectedCategory } from "./menuCategories";

describe("menuCategoryTabs", () => {
  it("groups by category with counts, in the order the menu comes in", () => {
    const tabs = menuCategoryTabs([
      { category: "Mains" },
      { category: "Cocktails" },
      { category: "Mains" },
      { category: "Beer" },
    ]);
    expect(tabs).toEqual([
      { category: "Mains", count: 2 },
      { category: "Cocktails", count: 1 },
      { category: "Beer", count: 1 },
    ]);
  });

  it("is empty for no items", () => {
    expect(menuCategoryTabs([])).toEqual([]);
  });
});

describe("moved", () => {
  it("swaps with the neighbour and stops at the ends", () => {
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moved(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("resolveSelectedCategory", () => {
  const tabs = menuCategoryTabs([{ category: "Beer" }, { category: "Mains" }]);

  it("keeps a requested category that exists", () => {
    expect(resolveSelectedCategory(tabs, "Mains")).toBe("Mains");
  });

  it("falls back to the first tab for a missing or unknown category", () => {
    expect(resolveSelectedCategory(tabs, undefined)).toBe("Beer");
    expect(resolveSelectedCategory(tabs, "Desserts")).toBe("Beer");
  });

  it("is null when there are no categories at all", () => {
    expect(resolveSelectedCategory([], "Beer")).toBeNull();
  });
});

describe("nearDuplicateCategory", () => {
  const existing = ["Cocktails", "Mains", "Soft drinks"];

  it("finds an existing category that differs only by case or spacing", () => {
    expect(nearDuplicateCategory("cocktails", existing)).toBe("Cocktails");
    expect(nearDuplicateCategory("  SOFT   drinks ", existing)).toBe("Soft drinks");
  });

  it("accepts the exact spelling, a spacing-only variant of it, a new name and blank", () => {
    expect(nearDuplicateCategory("Cocktails", existing)).toBeNull();
    expect(nearDuplicateCategory("  Soft   drinks ", existing)).toBeNull();
    expect(nearDuplicateCategory("Desserts", existing)).toBeNull();
    expect(nearDuplicateCategory("   ", existing)).toBeNull();
  });

  it("normalizes spacing the way the server stores it", () => {
    expect(normalizeCategory("  Soft   drinks ")).toBe("Soft drinks");
  });
});

describe("filterMenuByName", () => {
  it("matches part of a name, ignoring case and spaces around the text", async () => {
    const { filterMenuByName } = await import("./menuCategories");
    const items = [{ name: "Pad Thai" }, { name: "Green curry" }, { name: "thai iced tea" }];
    expect(filterMenuByName(items, "  THAI ").map((i) => i.name)).toEqual(["Pad Thai", "thai iced tea"]);
    expect(filterMenuByName(items, "")).toEqual(items);
    expect(filterMenuByName(items, undefined)).toEqual(items);
    expect(filterMenuByName(items, "zzz")).toEqual([]);
  });
});
