import type { MetadataRoute } from "next";
import { ROBOTS_ALLOW, ROBOTS_DISALLOW } from "@/lib/siteMeta";
import { SITE_URL } from "@/lib/siteUrl";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ROBOTS_ALLOW, disallow: ROBOTS_DISALLOW }, sitemap: `${SITE_URL}/sitemap.xml` };
}
