import type { JobFunction, Role } from "@/lib/session";

// Where a member of staff lands after signing in (an explicit deep link, `callbackUrl`, always wins
// and is handled by the caller).
//
// For everybody below MANAGER (STAFF, WAITER, CASHIER) the job function decides, because it says what the
// person actually does: an ENGINEER opens on the maintenance tasks, a THERAPIST on the spa schedule, a
// HOUSEKEEPER on room status; holding several, in that order; an HR director on the requests. Without a function, the role's own page: STAFF their
// schedule (the one page every account has), WAITER `/pos`, CASHIER `/admin/today`. MANAGER and ADMIN always open the dashboard, whatever functions they hold.
const ROLE_LANDING: Partial<Record<Role, string>> = { STAFF: "/admin/schedule", WAITER: "/pos", CASHIER: "/admin/today" };

const FUNCTION_LANDING: { fn: JobFunction; href: string }[] = [
  { fn: "ENGINEER", href: "/admin/maintenance" },
  { fn: "THERAPIST", href: "/admin/spa" },
  { fn: "HOUSEKEEPER", href: "/admin/housekeeping" },
  // The HR director's work is the requests waiting for them.
  { fn: "HR", href: "/admin/shift-requests" },
];

const DEFAULT_LANDING = "/admin";

export function staffLanding(role: string | null | undefined, functions: readonly string[] | null | undefined): string {
  const roleLanding = role ? ROLE_LANDING[role as Role] : undefined;
  if (!roleLanding) return DEFAULT_LANDING; // MANAGER, ADMIN, or an unknown role
  const held = functions ?? [];
  return FUNCTION_LANDING.find((l) => held.includes(l.fn))?.href ?? roleLanding;
}

// What a "go home" button is called, by where it leads (not-found and access-denied pages).
const LANDING_LABELS: Record<string, string> = {
  "/admin": "Go to Dashboard",
  "/admin/today": "Go to Today",
  "/admin/schedule": "Go to My schedule",
  "/pos": "Go to POS",
  "/admin/maintenance": "Go to Maintenance",
  "/admin/spa": "Go to Spa",
  "/admin/housekeeping": "Go to Housekeeping",
  "/admin/shift-requests": "Go to Shift requests",
};

export function staffHomeLink(role: string | null | undefined, functions: readonly string[] | null | undefined): { href: string; label: string } {
  const href = staffLanding(role, functions);
  return { href, label: LANDING_LABELS[href] ?? "Go to the start page" };
}

// The `callbackUrl` the login page may follow: a path on this site only. Anything else
// (`https://evil.example/admin`, `//evil.example`, `/\evil.example`, `javascript:`) is ignored, so a
// crafted login link can't send a freshly signed-in member of staff to a look-alike page that asks
// them to "sign in again" (audit finding M11). The address is judged as the browser will read it: it
// drops tabs and line breaks and takes "\\" for "/", so `/<tab>/evil.example` passed a check of the first
// two characters and still left the site.
export function safeCallbackUrl(callbackUrl: string | null | undefined): string | null {
  if (!callbackUrl || !callbackUrl.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(callbackUrl)) return null;
  const here = "http://this-site.invalid";
  try {
    const url = new URL(callbackUrl, here);
    // The router resolves the dots before it navigates, and a path that then begins with two slashes is another site.
    return url.origin === here && !url.pathname.startsWith("//") ? callbackUrl : null;
  } catch {
    return null;
  }
}
