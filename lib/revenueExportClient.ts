import { extractApiError } from "@/lib/apiError";
import { ADMIN_API_URL } from "@/lib/backend";
import { filenameFromDisposition } from "@/lib/bookingTrackerClient";

type ExportResult = { ok: true } | { ok: false; error: string };

// GET /reports/revenue-export (MANAGER+), saved as a download. A failure comes back as text for the button's own error
// line (a plain link would have shown the browser a JSON error page instead).
export async function downloadRevenueWorkbook(query: string): Promise<ExportResult> {
  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_URL}/reports/revenue-export?${query}`, { credentials: "include" });
  } catch {
    return { ok: false, error: "No connection — check the network and try again." };
  }
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // not JSON - the fallback below says what happened
    }
    return { ok: false, error: extractApiError(body, "Could not make the revenue workbook.") };
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const disposition = res.headers.get("content-disposition");
  link.href = url;
  link.download = disposition ? filenameFromDisposition(disposition) : "revenue.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return { ok: true };
}
