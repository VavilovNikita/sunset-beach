import { describe, expect, it } from "vitest";
import { leavingHref } from "@/lib/unsavedEdits";

const here = "https://hotel.test/admin/bookings/1?tab=a";
const link = (href: string, over = {}) => leavingHref({ href, target: "", download: false, ...over }, here);

describe("leavingHref", () => {
  it("names another page of the site, query and anchor kept", () => {
    expect(link("https://hotel.test/admin/today?x=1#top")).toBe("/admin/today?x=1#top");
  });
  it("lets through what keeps this page: an anchor, a new tab, a download", () => {
    expect(link("https://hotel.test/admin/bookings/1?tab=a#stay-dates")).toBeNull();
    expect(link("https://hotel.test/admin/bookings/1?tab=b")).toBeNull();
    expect(link("https://hotel.test/manual/", { target: "_blank" })).toBeNull();
    expect(link("https://hotel.test/file.csv", { download: true })).toBeNull();
  });
  it("leaves other sites and mail links to the browser", () => {
    expect(link("https://example.com/")).toBeNull();
    expect(link("mailto:a@example.com")).toBeNull();
    expect(link("")).toBeNull();
  });
});
