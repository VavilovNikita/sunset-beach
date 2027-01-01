"use client";

import { useState } from "react";
import { downloadRevenueWorkbook } from "@/lib/revenueExportClient";

// GET /reports/revenue-export, saved as a download; a failure is said next to the button.
export default function RevenueWorkbookButton({ query }: { query: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const result = await downloadRevenueWorkbook(query);
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm disabled:opacity-60"
      >
        {busy ? "Preparing…" : "Download revenue workbook (Excel)"}
      </button>
      {error && <span role="alert" className="text-xs text-coral">{error}</span>}
    </div>
  );
}
