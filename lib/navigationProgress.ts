// Whether a clicked link asks the server for another page of this site: another path, or the same one with other parameters
// (the next month of a schedule). An anchor on the page, a new tab, a download and another site do not.
export function loadsAnotherPage(link: { href: string; target: string; download: boolean }, current: string): boolean {
  if (!link.href || link.download || (link.target && link.target !== "_self")) return false;
  const to = new URL(link.href, current);
  const from = new URL(current);
  return to.origin === from.origin && to.pathname + to.search !== from.pathname + from.search;
}
