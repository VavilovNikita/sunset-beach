// /settings/print-layouts* (ADMIN only) through adminRequest. The page reads the saved layouts
// server-side (backendJson); these are the writes, the live preview and the logo upload.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { PrintAttemptResult } from "@/lib/posTypes";
import type { PrintLayout, PrintLayoutDocument, PrintLayoutInput, PrintLayoutPreview, PrintLayouts } from "@/lib/types";

type PrintLayoutsResult = { ok: true; layouts: PrintLayouts } | { ok: false; error: string };

export async function savePrintLayout(doc: PrintLayoutDocument, input: PrintLayoutInput): Promise<AdminResult<PrintLayout>> {
  return adminRequest<PrintLayout>(
    `/settings/print-layouts/${doc}`,
    adminJsonInit("PUT", input),
    "Could not save the layout.",
  );
}

export async function previewPrintLayout(
  doc: PrintLayoutDocument,
  input: PrintLayoutInput,
): Promise<AdminResult<PrintLayoutPreview>> {
  return adminRequest<PrintLayoutPreview>(
    `/settings/print-layouts/${doc}/preview`,
    adminJsonInit("POST", input),
    "Could not render the preview.",
  );
}

export async function uploadPrintLogo(file: File): Promise<PrintLayoutsResult> {
  const formData = new FormData();
  formData.append("file", file);
  const result = await adminRequest<PrintLayouts>(
    "/settings/print-layouts/logo",
    { method: "PUT", body: formData },
    "Could not upload the logo.",
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, layouts: result.data };
}

export async function deletePrintLogo(): Promise<AdminResult<PrintLayouts>> {
  return adminRequest<PrintLayouts>("/settings/print-layouts/logo", adminJsonInit("DELETE"), "Could not remove the logo.");
}

export async function testPrintLayout(
  doc: PrintLayoutDocument,
): Promise<AdminResult<PrintAttemptResult>> {
  return adminRequest<PrintAttemptResult>(
    `/settings/print-layouts/${doc}/test-print`,
    adminJsonInit("POST"),
    "Could not send the test print.",
  );
}
