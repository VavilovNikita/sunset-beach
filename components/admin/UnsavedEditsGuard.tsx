"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { leavingHref } from "@/lib/unsavedEdits";
import { waitForOwnBack } from "@/lib/useCloseOnBrowserBack";

// Asks before typed, unsaved edits are lost. Put it inside a form with `dirty` = "something differs from what was
// saved". Closing or reloading the tab is the browser's own prompt; a link to another page of the site asks in our
// dialog. A `router.push` after a save is not a click, so it is never asked about. The browser's Back button is not covered.
export default function UnsavedEditsGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // On window and in the capture phase: ahead of the link's own handler, which would start the navigation.
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const to = leavingHref({ href: link.href, target: link.target, download: link.hasAttribute("download") }, window.location.href);
      if (!to) return;
      e.preventDefault();
      e.stopPropagation();
      setHref(to);
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  if (href === null) return null;

  function leave(to: string) {
    setHref(null);
    // The dialog gives its history entry back first (lib/useCloseOnBrowserBack.ts); a push before that would be undone by it.
    let polls = 50;
    const go = () => {
      const wait = waitForOwnBack(polls--);
      if (wait !== null) window.setTimeout(go, wait);
      else router.push(to);
    };
    window.setTimeout(go, 20);
  }

  return (
    <ConfirmDialog
      eyebrow="Unsaved changes"
      title="Leave without saving?"
      confirmLabel="Leave without saving"
      backLabel="Stay on this page"
      busy={false}
      error={null}
      onConfirm={() => leave(href)}
      onBack={() => setHref(null)}
    >
      <p className="text-sm text-cream/60">What you typed here has not been saved and will be lost.</p>
    </ConfirmDialog>
  );
}
