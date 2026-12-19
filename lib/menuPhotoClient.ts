// Calls for a menu item's photo (components/admin/MenuItemPhoto.tsx). Failures come back as text for
// the control they belong to - never thrown.
import { ADMIN_API_URL } from "@/lib/backend";
import { extractApiError } from "@/lib/apiError";
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { MenuItem } from "@/lib/posTypes";

type PhotoCreditInput = { credit: string; license: string; sourceUrl: string };
export async function uploadMenuPhoto(itemId: string, file: File, credit: PhotoCreditInput): Promise<AdminResult<MenuItem>> {
  const form = new FormData();
  form.append("file", file);
  if (credit.credit.trim()) form.append("credit", credit.credit.trim());
  if (credit.license.trim()) form.append("license", credit.license.trim());
  if (credit.sourceUrl.trim()) form.append("sourceUrl", credit.sourceUrl.trim());
  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_URL}/menu/${itemId}/image`, { method: "POST", credentials: "include", body: form });
  } catch {
    return { ok: false, error: "No connection - check the network and try again.", status: 0 };
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, error: extractApiError(body, "Upload failed."), status: res.status, body };
  return { ok: true, data: body as MenuItem, status: res.status };
}

export async function setMenuPhotoFromUrl(itemId: string, imageUrl: string, credit: PhotoCreditInput): Promise<AdminResult<MenuItem>> {
  return adminRequest<MenuItem>(
    `/menu/${itemId}/image/from-url`,
    adminJsonInit("POST", {
      imageUrl: imageUrl.trim(),
      credit: credit.credit.trim() || undefined,
      license: credit.license.trim() || undefined,
      sourceUrl: credit.sourceUrl.trim() || undefined,
    }),
    "The image could not be downloaded."
  );
}

export async function removeMenuPhoto(itemId: string): Promise<AdminResult<MenuItem>> {
  return adminRequest<MenuItem>(`/menu/${itemId}/image`, { method: "DELETE" }, "Could not remove the photo.");
}
