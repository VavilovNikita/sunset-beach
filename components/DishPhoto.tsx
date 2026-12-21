"use client";

import { useEffect, useState } from "react";
import MenuThumb from "@/components/MenuThumb";
import { resolveImageUrl } from "@/lib/backend";
import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";

// The large photo of a dish's page; a tap shows the whole picture, uncropped. A dish without a photo, or whose file
// is gone, shows MenuThumb's placeholder and nothing to tap.
export default function DishPhoto({ imagePath, alt }: { imagePath: string | null | undefined; alt: string }) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  useCloseOnBrowserBack(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const thumb = (
    <MenuThumb
      imagePath={imagePath}
      alt={alt}
      className="w-full aspect-[4/3] rounded-2xl"
      sizes="(min-width: 768px) 768px, 100vw"
      priority
      onFail={() => setFailed(true)}
    />
  );
  if (!imagePath || failed) return thumb;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Show the photo of ${alt} at full size`} className="block w-full cursor-zoom-in">
        {thumb}
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-[100] bg-black/95">
          <button type="button" autoFocus onClick={() => setOpen(false)} aria-label="Close the photo" className="block h-full w-full cursor-zoom-out p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveImageUrl(imagePath)} alt={alt} className="h-full w-full object-contain" />
          </button>
          <span aria-hidden="true" className="pointer-events-none absolute right-4 top-3 text-3xl text-white/80">×</span>
        </div>
      )}
    </>
  );
}
