import { describe, expect, it } from "vitest";
import { resolveImageUrl } from "@/lib/backend";

describe("resolveImageUrl", () => {
  it("keeps an uploaded photo on the page's own origin", () => {
    expect(resolveImageUrl("/uploads/menu/abc/x.jpg")).toBe("/api/uploads/menu/abc/x.jpg");
    expect(resolveImageUrl("/uploads/rooms/r1/a.png")).toBe("/api/uploads/rooms/r1/a.png");
  });

  it("leaves bundled photos and an empty value alone", () => {
    expect(resolveImageUrl("/images/rooms/a.jpg")).toBe("/images/rooms/a.jpg");
    expect(resolveImageUrl(undefined)).toBeUndefined();
  });
});
