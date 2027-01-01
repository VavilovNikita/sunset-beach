import type { Metadata } from "next";

// The tab icon of every section (files in /public; a phone asks for /apple-touch-icon.png by itself).
export const SITE_ICONS: Metadata["icons"] = { icon: "/favicon.ico", apple: "/apple-touch-icon.png" };

// The picture a link sent in a chat shows: the resort's beach at sunset, 1200 x 630.
export const SHARE_IMAGE = { url: "/images/share.jpg", width: 1200, height: 630, alt: "Sunset on the beach of The Sunset Beach Resort & Spa, Koh Samui" };

// The guest pages a search engine should know. /privacy and /terms are left out while they hold the placeholder text.
export const SITEMAP_PATHS = ["/", "/rooms", "/booking", "/restaurant", "/menu", "/spa", "/weddings", "/about", "/koh-samui", "/contact"];

// Staff screens, guest accounts and a table's order belong to nobody's search results. Uploaded photos are served under
// /api/uploads and are what a shared link of a dish shows, so they stay open.
export const ROBOTS_DISALLOW = ["/admin", "/pos", "/guest", "/order", "/login", "/api/"];
export const ROBOTS_ALLOW = ["/", "/api/uploads/"];
