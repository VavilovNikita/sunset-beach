"use client";

import FilePickerButton from "@/components/FilePickerButton";

import { useRef, useState } from "react";
import UploadedImage from "@/components/UploadedImage";
import { useRouter } from "next/navigation";
import { resolveImageUrl } from "@/lib/backend";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";

export default function RoomImageUploader({
  roomId,
  images,
}: {
  roomId: string;
  images: string[];
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setError(null);

    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append("files", f));

    const result = await adminRequest(`/rooms/${roomId}/images`, { method: "POST", body: formData }, "Upload failed.");
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  const [promoting, setPromoting] = useState<string | null>(null);

  async function handleMakeFirst(imagePath: string) {
    setPromoting(imagePath);
    setError(null);
    const result = await adminRequest(`/rooms/${roomId}/images/first`, adminJsonInit("PUT", { path: imagePath }), "Could not change the first photo.");
    setPromoting(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  const [confirmingRemoval, setConfirmingRemoval] = useState<string | null>(null);

  async function handleRemove(imagePath: string): Promise<string | null> {
    setRemoving(imagePath);
    setError(null);

    const result = await adminRequest(`/rooms/${roomId}/images`, adminJsonInit("DELETE", { path: imagePath }), "Could not remove photo.");
    setRemoving(null);
    if (!result.ok) return result.error;
    router.refresh();
    return null;
  }

  return (
    <div className="max-w-xl">
      <p className="eyebrow text-cream/60 mb-2">Photos</p>
      {images.length > 1 && <p className="text-sm text-cream/60 mb-3">Guests see the first photo first: it is the room&rsquo;s picture on the website.</p>}

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mb-4">
        {images.map((src, i) => (
          <div key={src}>
            <div className="relative aspect-[4/3] rounded-lg overflow-hidden">
              <UploadedImage
                src={resolveImageUrl(src)!}
                alt=""
                fill
                sizes="150px"
                className="object-cover"
                unoptimized={src.startsWith("/uploads/")}
              />
              {/* Always visible and corner-sized, never a hover-revealed overlay across the whole
                  thumbnail: a touch screen has no hover, so an invisible full-size Remove button
                  made the first tap anywhere on a photo delete it. The confirm in handleRemove is
                  the second guard. */}
              <button
                type="button"
                onClick={() => setConfirmingRemoval(src)}
                disabled={removing === src}
                aria-label="Remove photo"
                title="Remove photo"
                className="absolute top-1 right-1 w-11 h-11 flex items-center justify-center rounded-full bg-ink/75 text-cream hover:bg-coral transition-colors disabled:opacity-60"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              {removing === src && (
                <div className="absolute inset-0 bg-ink/70 flex items-center justify-center text-xs text-cream pointer-events-none">
                  Removing…
                </div>
              )}
            </div>
            {images.length > 1 &&
              (i === 0 ? (
                <p className="text-xs text-cream/60 mt-1 min-h-11 flex items-center">First photo</p>
              ) : (
                <button
                  type="button"
                  onClick={() => handleMakeFirst(src)}
                  disabled={promoting !== null}
                  className="text-xs text-left text-sea hover:text-coral transition-colors mt-1 min-h-11 disabled:opacity-50"
                >
                  {promoting === src ? "Moving…" : "Make this the first photo"}
                </button>
              ))}
          </div>
        ))}
        {images.length === 0 && <p className="col-span-full text-sm text-cream/50">No photos yet.</p>}
      </div>

      <FilePickerButton
        inputRef={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleUpload}
        disabled={uploading}
        label="Add photos"
      />
      {uploading && <p className="text-sm text-cream/50 mt-2">Uploading…</p>}
      {error && <p className="text-sm text-coral mt-2">{error}</p>}
      {confirmingRemoval && (
        <ConfirmActionDialog
          eyebrow="Photo"
          title="Remove this photo from the room?"
          confirmLabel="Remove photo"
          busyLabel="Removing…"
          action={() => handleRemove(confirmingRemoval)}
          onDone={() => setConfirmingRemoval(null)}
          onBack={() => setConfirmingRemoval(null)}
        >
          <p className="text-sm text-cream/60">This can&rsquo;t be undone.</p>
        </ConfirmActionDialog>
      )}
    </div>
  );
}
