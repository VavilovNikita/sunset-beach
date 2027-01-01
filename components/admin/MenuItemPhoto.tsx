"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FilePickerButton from "@/components/FilePickerButton";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import MenuThumb from "@/components/MenuThumb";
import { adminPhotoOrigin } from "@/lib/menuPhoto";
import { removeMenuPhoto, setMenuPhotoFromUrl, uploadMenuPhoto } from "@/lib/menuPhotoClient";
import type { AdminResult } from "@/lib/adminFetch";
import type { MenuItem } from "@/lib/posTypes";

// The photo block of the menu item's edit page. A photo is illustrative: staff can put a real one over it at any
// time. Credit, licence and source describe a photo found elsewhere - leave them empty for the hotel's own.
export default function MenuItemPhoto({ item }: { item: MenuItem }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  // Empty every time: they describe the next photo. Filled from the present one, its author went onto the hotel's own
  // photo that replaced it. What is saved now is said beside the picture.
  const [credit, setCredit] = useState("");
  const [license, setLicense] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"upload" | "link" | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);

  const creditInput = { credit, license, sourceUrl };

  function applied(result: AdminResult<MenuItem>) {
    if (!result.ok) return;
    setCredit("");
    setLicense("");
    setSourceUrl("");
    router.refresh();
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy("upload");
    setFileError(null);
    const result = await uploadMenuPhoto(item.id, file, creditInput);
    setBusy(null);
    if (fileInput.current) fileInput.current.value = "";
    if (!result.ok) setFileError(result.error);
    applied(result);
  }

  async function handleLink(e: React.FormEvent) {
    e.preventDefault();
    if (!link.trim()) return;
    setBusy("link");
    setLinkError(null);
    const result = await setMenuPhotoFromUrl(item.id, link, creditInput);
    setBusy(null);
    if (!result.ok) setLinkError(result.error);
    else setLink("");
    applied(result);
  }

  async function handleRemove(): Promise<string | null> {
    const result = await removeMenuPhoto(item.id);
    if (!result.ok) return result.error;
    setCredit("");
    setLicense("");
    setSourceUrl("");
    router.refresh();
    return null;
  }

  const field = "w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream placeholder:text-cream/40 focus:outline-none focus:border-coral";

  return (
    <section className="mt-12 max-w-xl border-t border-cream/10 pt-8">
      <h2 className="font-display italic text-2xl mb-1">Photo</h2>
      <p className="text-sm text-cream/50 mb-5">
        Shown to guests on the menu page. A photo is for illustration - replace it with a real one of the dish at any time.
      </p>

      <div className="flex items-start gap-4 mb-6">
        <MenuThumb imagePath={item.imagePath} alt={item.name} variant="admin" className="w-32 h-32" sizes="128px" />
        <div className="text-sm text-cream/60 pt-1">
          <p>{adminPhotoOrigin(item)}</p>
          {item.imageSourceUrl && (
            <a href={item.imageSourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="text-sea hover:text-coral break-all">
              Source page
            </a>
          )}
          {item.imagePath && (
            <button type="button" onClick={() => setConfirmingRemoval(true)} className="block mt-3 text-coral hover:text-cream transition-colors">
              Remove photo
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4 mb-6">
        <p className="eyebrow text-cream/60">Where the photo comes from</p>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">
            Author <span className="normal-case tracking-normal text-cream/40">(optional)</span>
          </span>
          <input type="text" maxLength={200} value={credit} onChange={(e) => setCredit(e.target.value)} className={field} /></label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block"><span className="eyebrow text-cream/60 block mb-1">
              Licence <span className="normal-case tracking-normal text-cream/40">(optional)</span>
            </span>
            <input
              type="text"
              maxLength={60}
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              placeholder="e.g. Unsplash License, CC BY 2.0"
              className={field}
            /></label>
          </div>
          <div>
            <label className="block"><span className="eyebrow text-cream/60 block mb-1">
              Source page <span className="normal-case tracking-normal text-cream/40">(optional)</span>
            </span>
            <input type="url" maxLength={500} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" className={field} /></label>
          </div>
        </div>
        <p className="text-xs text-cream/40">
          Leave all three empty for the hotel&rsquo;s own photo. They are saved together with the next photo you upload or add from a link.
        </p>
      </div>

      <div className="mb-6">
        <FilePickerButton
          inputRef={fileInput}
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFile}
          disabled={busy !== null}
          label={item.imagePath ? "Replace photo" : "Upload photo"}
        />
        {busy === "upload" && <p className="text-sm text-cream/50 mt-2">Uploading…</p>}
        {fileError && <p className="text-sm text-coral mt-2">{fileError}</p>}
      </div>

      <form onSubmit={handleLink}>
        <label className="eyebrow text-cream/60 block mb-1">Photo from link</label>
        <div className="flex flex-wrap items-end gap-3">
          <input aria-label="Photo from link"
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://images.unsplash.com/..."
            className={`${field} flex-1 min-w-[16rem]`}
          />
          <button
            type="submit"
            disabled={busy !== null || !link.trim()}
            className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy === "link" ? "Downloading…" : "Use this link"}
          </button>
        </div>
        <p className="text-xs text-cream/40 mt-2">The server downloads the picture itself. Only Unsplash, Pexels, Pixabay and Wikimedia links are accepted.</p>
        {linkError && <p className="text-sm text-coral mt-2">{linkError}</p>}
      </form>

      {confirmingRemoval && (
        <ConfirmActionDialog
          eyebrow="Photo"
          title="Remove this photo?"
          confirmLabel="Remove photo"
          busyLabel="Removing…"
          action={handleRemove}
          onDone={() => setConfirmingRemoval(false)}
          onBack={() => setConfirmingRemoval(false)}
        >
          <p className="text-sm text-cream/60">Guests will see the menu item without a picture.</p>
        </ConfirmActionDialog>
      )}
    </section>
  );
}
