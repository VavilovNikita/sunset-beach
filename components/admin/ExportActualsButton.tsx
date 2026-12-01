"use client";

import { useState } from "react";
import { exportRosterActualsXlsx } from "@/lib/rosterClient";

// The month's attendance workbook (GET /roster/actuals-export, MANAGER+ - render it only for someone the
// server will accept). On the Grid and Attendance tabs; the staff manual quotes the label. The download is
// built here from the blob, so the reader stays on the page, and a refusal is said beside the button.
export default function ExportActualsButton({ year, month }: { year: number; month: number }) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport() {
    setExporting(true);
    setError(null);
    const result = await exportRosterActualsXlsx(year, month);
    setExporting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const url = URL.createObjectURL(result.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `roster-actuals-${year}-${String(month).padStart(2, "0")}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="print:hidden flex items-center gap-3 flex-wrap">
      <button
        type="button"
        onClick={handleExport}
        disabled={exporting}
        className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm disabled:opacity-60"
      >
        {exporting ? "Exporting…" : "Export actuals (Excel)"}
      </button>
      {error && <p className="text-sm text-coral">{error}</p>}
    </div>
  );
}
