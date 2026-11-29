// Client calls for sick leave and medical certificates (see the backend's openapi.yaml, MedicalCertificates).
// Uploads are multipart through the same admin proxy as everything else; a download is fetched as a blob so a
// refusal can be said beside the button instead of replacing the page with an error body.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import { ADMIN_API_URL } from "@/lib/backend";
import { extractApiError } from "@/lib/apiError";
import type { MedicalCertificate, MedicalCertificateUpdateInput, RosterMedicalLeaveResult } from "@/lib/types";

export type Upload = { note?: string; files: File[] };

function formData(fields: Record<string, string>, upload: Upload): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  if (upload.note?.trim()) form.append("note", upload.note.trim());
  for (const file of upload.files) form.append("files", file);
  return form;
}

// The web server in front of the app refuses an oversized body with its own HTML page, which carries no
// sentence of ours.
async function send<T>(path: string, body: FormData, fallback: string): Promise<AdminResult<T>> {
  const result = await adminRequest<T>(path, { method: "POST", body }, fallback);
  if (!result.ok && result.status === 413) {
    return { ...result, error: "The server refused the upload as too large. Send fewer or smaller files." };
  }
  return result;
}

export function recordMedicalLeave(
  input: { employeeUserId: string; fromDate: string; toDate: string; shiftCodeId: string },
  upload: Upload
): Promise<AdminResult<RosterMedicalLeaveResult>> {
  return send("/roster/medical-leave", formData(input, upload), "Could not record the sick leave.");
}

export function createMedicalCertificate(
  input: { employeeUserId: string; fromDate: string; toDate: string },
  upload: Upload
): Promise<AdminResult<MedicalCertificate>> {
  return send("/medical-certificates", formData(input, upload), "Could not upload the certificate.");
}

export function addMedicalCertificateFiles(id: string, files: File[]): Promise<AdminResult<MedicalCertificate>> {
  return send(`/medical-certificates/${id}/files`, formData({}, { files }), "Could not add the files.");
}

export function listMedicalCertificates(params: {
  employeeUserId?: string;
  from?: string;
  to?: string;
}): Promise<AdminResult<MedicalCertificate[]>> {
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  return adminRequest(`/medical-certificates?${query.toString()}`, undefined, "Could not load the certificates.");
}

export function updateMedicalCertificate(id: string, input: MedicalCertificateUpdateInput): Promise<AdminResult<MedicalCertificate>> {
  return adminRequest(`/medical-certificates/${id}`, adminJsonInit("PATCH", input), "Could not save the certificate.");
}

export function deleteMedicalCertificate(id: string): Promise<AdminResult<{ ok: boolean }>> {
  return adminRequest(`/medical-certificates/${id}`, { method: "DELETE" }, "Could not delete the certificate.");
}

export function deleteMedicalCertificateFile(id: string, fileId: string): Promise<AdminResult<MedicalCertificate>> {
  return adminRequest(`/medical-certificates/${id}/files/${fileId}`, { method: "DELETE" }, "Could not delete the file.");
}

// Saves the file on this device under its own name. Returns null, or the reason it could not.
export async function downloadMedicalCertificateFile(id: string, fileId: string, fileName: string): Promise<string | null> {
  const fallback = "Could not open the file.";
  let blob: Blob;
  try {
    const res = await fetch(`${ADMIN_API_URL}/medical-certificates/${id}/files/${fileId}`, { credentials: "include", cache: "no-store" });
    if (!res.ok) {
      return extractApiError(await res.json().catch(() => null), fallback);
    }
    blob = await res.blob();
  } catch {
    return "No connection — check the network and try again.";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked a moment later: some browsers read the blob only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return null;
}
