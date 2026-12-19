"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { GUEST_MENU_URL } from "@/lib/siteUrl";

// "QR code for guests": the public menu page's address as a QR code for table cards and tents. The same link goes
// into Google Maps -> the business profile's "Menu" field. The PNG is large (print quality); the preview is small.
export default function MenuGuestQr() {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || preview) return;
    QRCode.toDataURL(GUEST_MENU_URL, { width: 320, margin: 2 })
      .then(setPreview)
      .catch(() => setError("Could not generate the QR code - try again."));
  }, [open, preview]);

  async function download() {
    setError(null);
    try {
      const url = await QRCode.toDataURL(GUEST_MENU_URL, { width: 2000, margin: 4, errorCorrectionLevel: "M" });
      const a = document.createElement("a");
      a.href = url;
      a.download = "sunset-beach-menu-qr.png";
      a.click();
    } catch {
      setError("Could not generate the QR code - try again.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(GUEST_MENU_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy - select the link and copy it by hand.");
    }
  }

  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="rounded-full bg-ink2 hover:bg-ink3 transition-colors px-5 py-2 text-sm font-medium text-cream/80"
      >
        QR code for guests
      </button>
      {open && (
        <div className="mt-4 flex flex-wrap items-start gap-6 bg-ink2/40 border border-cream/10 rounded-xl p-5 max-w-xl">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL, not a resolvable next/image src
            <img src={preview} alt="QR code of the guest menu page" width={160} height={160} className="rounded bg-white" />
          ) : (
            <div className="w-40 h-40 rounded bg-ink3" aria-hidden="true" />
          )}
          <div className="flex-1 min-w-[14rem] space-y-3 text-sm">
            <p className="break-all text-cream">{GUEST_MENU_URL}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={download} className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 font-medium">
                Download PNG
              </button>
              <button type="button" onClick={copy} className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 font-medium">
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
            <p className="text-xs text-cream/50">
              Print it on table cards or table tents. The same link goes into Google Maps &rarr; your business profile &rarr; Menu.
            </p>
            {error && <p className="text-xs text-coral">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
