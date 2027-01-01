import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROBOTS_DISALLOW, SHARE_IMAGE, SITEMAP_PATHS } from "./siteMeta";

describe("what the site tells search engines and chats", () => {
  it("lists only pages that exist and are not closed to robots", () => {
    for (const path of SITEMAP_PATHS) {
      expect(existsSync(`app/(site)${path === "/" ? "" : path}/page.tsx`), path).toBe(true);
      expect(ROBOTS_DISALLOW.some((closed) => path.startsWith(closed)), path).toBe(false);
    }
  });
  it("has the files it points at", () => {
    for (const file of [SHARE_IMAGE.url, "/favicon.ico", "/apple-touch-icon.png"]) expect(existsSync(`public${file}`), file).toBe(true);
  });
});
