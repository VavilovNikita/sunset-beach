"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { loadsAnotherPage } from "@/lib/navigationProgress";

const GIVE_UP_MS = 30_000;

// A thin bar at the top from the click on a link until the new page is on screen: the server draws the page first, so on a
// slow connection a press used to look ignored. Not a loading.tsx - that would answer 200 before the page has decided to
// redirect or to say "not found". A click that the unsaved-edits question stopped never reaches this listener.
export default function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [going, setGoing] = useState(false);

  useEffect(() => setGoing(false), [pathname, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (loadsAnotherPage({ href: link.href, target: link.target, download: link.hasAttribute("download") }, window.location.href)) setGoing(true);
    };
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!going) return;
    const timer = window.setTimeout(() => setGoing(false), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [going]);

  if (!going) return null;
  return (
    <div role="status" aria-label="Loading the page" className="fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden print:hidden">
      <div className="nav-progress-bar h-full w-1/3 bg-coral" />
    </div>
  );
}
