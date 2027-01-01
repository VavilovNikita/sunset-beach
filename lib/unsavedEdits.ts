// Where a clicked link leads if following it would lose the edits on this page: an address of this site to push, or null
// (a new tab, a download, another site or a mail link - the browser's own prompt covers those - or this same page, whose tabs and anchors keep what is typed).
// Pure, tested in unsavedEdits.test.ts.
export function leavingHref(link: { href: string; target: string; download: boolean }, current: string): string | null {
  if (!link.href || link.download || (link.target && link.target !== "_self")) return null;
  const to = new URL(link.href, current);
  const from = new URL(current);
  if (to.origin !== from.origin) return null;
  if (to.pathname === from.pathname) return null;
  return to.pathname + to.search + to.hash;
}
