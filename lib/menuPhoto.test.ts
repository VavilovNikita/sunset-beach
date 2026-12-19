import { describe, expect, it } from "vitest";
import { adminPhotoOrigin, groupGuestMenu, guestPhotoCredit, licenseRequiresCredit } from "./menuPhoto";
import type { MenuItem } from "./posTypes";

function item(over: Partial<MenuItem>): MenuItem {
  return {
    id: "i",
    name: "Dish",
    description: "",
    category: "Mains",
    department: "KITCHEN",
    price: "100.00",
    isAvailable: true,
    durationMinutes: null,
    createdAt: "2026-12-19T00:00:00Z",
    ...over,
  };
}

describe("licenseRequiresCredit", () => {
  it("is true for the CC BY family", () => {
    for (const l of ["CC BY 2.0", "cc by-sa 4.0", "CC-BY 3.0", " CC BY "]) expect(licenseRequiresCredit(l)).toBe(true);
  });
  it("is false for licences that need no credit and for none", () => {
    for (const l of ["CC0", "Public Domain", "Unsplash License", "Pexels License", "Pixabay Content License", "", null, undefined]) {
      expect(licenseRequiresCredit(l)).toBe(false);
    }
  });
});

describe("guestPhotoCredit", () => {
  it("words the line and links the source for a CC BY photo", () => {
    expect(
      guestPhotoCredit(item({ imagePath: "/uploads/menu/a/b.jpg", imageCredit: "Jane Doe", imageLicense: "CC BY 2.0", imageSourceUrl: "https://commons.wikimedia.org/x" }))
    ).toEqual({ text: "Photo: Jane Doe, CC BY 2.0", href: "https://commons.wikimedia.org/x" });
  });
  it("shows nothing for a licence without attribution, and for no photo", () => {
    expect(guestPhotoCredit(item({ imagePath: "/p", imageCredit: "A", imageLicense: "Unsplash License" }))).toBeNull();
    expect(guestPhotoCredit(item({ imageCredit: "A", imageLicense: "CC BY 2.0" }))).toBeNull();
  });
  it("never links a source that is not http(s)", () => {
    expect(guestPhotoCredit(item({ imagePath: "/p", imageCredit: "A", imageLicense: "CC BY 2.0", imageSourceUrl: "javascript:alert(1)" }))?.href).toBeNull();
  });
});

describe("adminPhotoOrigin", () => {
  it("says what the photo is", () => {
    expect(adminPhotoOrigin(item({}))).toBe("No photo");
    expect(adminPhotoOrigin(item({ imagePath: "/p" }))).toBe("The hotel's own photo");
    expect(adminPhotoOrigin(item({ imagePath: "/p", imageCredit: "Pexels - A", imageLicense: "Pexels License" }))).toBe("Pexels - A · Pexels License");
  });
});

describe("groupGuestMenu", () => {
  it("puts the kitchen's categories first, sorts by name and numbers the anchors", () => {
    const sections = groupGuestMenu([
      item({ id: "1", name: "Mojito", category: "Cocktails", department: "BAR" }),
      item({ id: "2", name: "Pad Thai", category: "Mains" }),
      item({ id: "3", name: "Green curry", category: "Mains" }),
      item({ id: "4", name: "Mango", category: "Desserts" }),
    ]);
    expect(sections.map((s) => s.category)).toEqual(["Desserts", "Mains", "Cocktails"]);
    expect(sections[1].items.map((i) => i.name)).toEqual(["Green curry", "Pad Thai"]);
    expect(sections.map((s) => s.id)).toEqual(["cat-0", "cat-1", "cat-2"]);
  });
  it("leaves out spa treatments and unavailable items", () => {
    expect(groupGuestMenu([item({ department: "SPA" }), item({ isAvailable: false })])).toEqual([]);
  });
});
