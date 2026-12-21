import { describe, expect, it } from "vitest";
import { findDish, metaDescription } from "@/lib/menuDish";
import { groupGuestMenu } from "@/lib/menuPhoto";
import type { MenuItem } from "@/lib/posTypes";

function item(id: string, name: string, category: string, department: MenuItem["department"] = "KITCHEN"): MenuItem {
  return { id, name, category, department, price: "100.00", description: "", isAvailable: true } as MenuItem;
}

const sections = groupGuestMenu([
  item("mojito", "Mojito", "Cocktails", "BAR"),
  item("b", "Banana pancake", "Breakfast"),
  item("a", "Avocado toast", "Breakfast"),
  item("c", "Congee", "Breakfast"),
  item("spa", "Massage", "Spa", "SPA"),
]);

describe("findDish", () => {
  it("gives the section anchor and the neighbours in the order of the list", () => {
    const dish = findDish(sections, "b")!;
    expect(dish.section.id).toBe("cat-0");
    expect(dish.previous?.id).toBe("a");
    expect(dish.next?.id).toBe("c");
  });

  it("does not wrap round or leave the category", () => {
    expect(findDish(sections, "a")!.previous).toBeNull();
    expect(findDish(sections, "c")!.next).toBeNull();
    const drink = findDish(sections, "mojito")!;
    expect(drink.section.id).toBe("cat-1");
    expect([drink.previous, drink.next]).toEqual([null, null]);
  });

  it("finds nothing that the guest menu does not list", () => {
    expect(findDish(sections, "spa")).toBeNull();
    expect(findDish(sections, "nope")).toBeNull();
  });
});

describe("metaDescription", () => {
  it("keeps a short text on one line and has nothing for an empty one", () => {
    expect(metaDescription("  Rice,\nmango.  ")).toBe("Rice, mango.");
    expect(metaDescription("   ")).toBeNull();
    expect(metaDescription(undefined)).toBeNull();
  });

  it("cuts a long text between words", () => {
    const cut = metaDescription("mango ".repeat(60))!;
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(cut.endsWith("mango…")).toBe(true);
  });

  it("cuts a text without spaces by characters", () => {
    expect(Array.from(metaDescription("ข".repeat(300))!)).toHaveLength(160);
  });
});
