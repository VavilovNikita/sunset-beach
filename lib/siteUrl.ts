// The public address of the website - what a printed QR code or a Google profile link must point at, whatever host
// the admin happens to be opened on. Overridable for a staging copy.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sunsetsamui.com").replace(/\/+$/, "");

export const GUEST_MENU_URL = `${SITE_URL}/menu`;
