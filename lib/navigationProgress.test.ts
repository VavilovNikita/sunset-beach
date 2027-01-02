import { describe, expect, it } from "vitest";
import { loadsAnotherPage } from "@/lib/navigationProgress";

const here = "https://hotel.test/admin/roster?year=2027&month=1#top";
const link = (href: string, extra = {}) => ({ href, target: "", download: false, ...extra });

describe("loadsAnotherPage", () => {
  it("is another path or other parameters of this site", () => {
    expect(loadsAnotherPage(link("/admin/today"), here)).toBe(true);
    expect(loadsAnotherPage(link("/admin/roster?year=2027&month=2"), here)).toBe(true);
  });
  it("is not an anchor, a new tab, a download, a mail link or another site", () => {
    expect(loadsAnotherPage(link("/admin/roster?year=2027&month=1#grid"), here)).toBe(false);
    expect(loadsAnotherPage(link("/admin/today", { target: "_blank" }), here)).toBe(false);
    expect(loadsAnotherPage(link("/file.xlsx", { download: true }), here)).toBe(false);
    expect(loadsAnotherPage(link("mailto:a@b.test"), here)).toBe(false);
    expect(loadsAnotherPage(link("https://other.test/"), here)).toBe(false);
  });
});
