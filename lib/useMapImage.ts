"use client";

import { useEffect, useState } from "react";
import { mapImageRetryDelayMs } from "@/lib/mapImageFallback";

// The load state of a map screen's background image. A load that fails is remembered only until the next try: the
// screen shows its fallback meanwhile and probes the image again on a backoff (lib/mapImageFallback.ts), and the plan
// is back as soon as one probe loads. Keyed by the URL, so a re-upload (new ?v=) starts fresh.
export function useMapImage(src: string | null): { failed: boolean; onFailed: () => void } {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const failed = src !== null && failedSrc === src;

  useEffect(() => {
    if (!failed || src === null) return;
    const timer = setTimeout(() => {
      const probe = new Image();
      probe.onload = () => {
        setAttempts(0);
        setFailedSrc(null);
      };
      probe.onerror = () => setAttempts((n) => n + 1);
      probe.src = `${src}${src.includes("?") ? "&" : "?"}retry=${Date.now()}`;
    }, mapImageRetryDelayMs(attempts));
    return () => clearTimeout(timer);
  }, [failed, src, attempts]);

  return { failed, onFailed: () => setFailedSrc(src) };
}
