"use client";

import { useState } from "react";
import Image from "next/image";
import UploadedImage from "@/components/UploadedImage";
import { resolveImageUrl } from "@/lib/backend";

// A menu item's picture in a box the parent sizes (`className`, e.g. "w-16 h-16"). One component for every place
// that shows it: the guest menu page, the guest ordering lists (guest: a file that is gone falls back to the plain
// placeholder, so a guest never sees a broken image) and the admin lists (admin: the "File not found" tile, so staff
// notice a lost file). No photo is the same neutral placeholder either way. Loaded lazily, except with
// `priority` (the page's main picture).
export default function MenuThumb({
  imagePath,
  alt,
  className = "w-16 h-16",
  variant = "guest",
  sizes = "96px",
  priority = false,
  onFail,
}: {
  imagePath: string | null | undefined;
  alt: string;
  className?: string;
  variant?: "guest" | "admin";
  sizes?: string;
  priority?: boolean;
  onFail?: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = imagePath ? resolveImageUrl(imagePath)! : null;
  const box = `relative shrink-0 overflow-hidden rounded-lg ${className}`;

  if (src && variant === "admin") {
    return (
      <div className={box}>
        <UploadedImage src={src} alt={alt} fill sizes={sizes} className="object-cover" unoptimized />
      </div>
    );
  }

  if (src && failedSrc !== src) {
    return (
      <div className={box}>
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          className="object-cover"
          priority={priority}
          loading={priority ? undefined : "lazy"}
          unoptimized
          onError={() => {
            setFailedSrc(src);
            onFail?.();
          }}
        />
      </div>
    );
  }

  return (
    <div className={`${box} bg-gradient-to-br from-ink3 to-ink2 border border-cream/10`} role="img" aria-label={src ? "" : alt}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 m-auto w-1/2 h-1/2 text-cream/25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="24" cy="24" r="14" />
        <circle cx="24" cy="24" r="8" />
        <path d="M6 10v12M10 10v12M6 16h4M42 10c-3 3-3 10 0 12v14" />
      </svg>
    </div>
  );
}
