"use client";

import { formatTimestamp } from "@/lib/formatDate";

import { useState } from "react";
import { usePolling } from "@/lib/usePolling";
import { PRINT_JOB_STATUS_LABELS, PRINT_JOB_STATUS_STYLES, PRINT_DOCUMENT_TYPE_LABELS } from "@/lib/posOrders";
import { fetchPrintJobsForFilter, retryPrintJob, dismissPrintJobs } from "@/lib/pos/printJobsClient";
import {
  PRINT_QUEUE_FILTERS,
  PRINT_QUEUE_FILTER_LABELS,
  emptyPrintQueueText,
  jobMatchesFilter,
  type PrintQueueFilter,
} from "@/lib/printQueue";
import type { PrintJob } from "@/lib/posTypes";

// What comes back is already scoped server-side to what this role may see (WAITER/CASHIER: their
// own kitchen/bar tickets and pre-bills only; Z-reports and guest receipts are hidden) — rendered
// as-is, no client-side filtering on top of that. Dismiss is the same WAITER+ floor as retry, not
// a higher one - a dismissal can only ever touch a document type this role could already see and
// retry, and the person who told the kitchen by voice that a ticket doesn't need reprinting is
// routinely the one standing here, not a manager who wasn't.
export default function PosPrintQueue({
  initialJobs,
  initialFilter,
  limited,
}: {
  initialJobs: PrintJob[];
  initialFilter: PrintQueueFilter;
  // Below MANAGER the server lists only kitchen, bar and pre-bill jobs.
  limited: boolean;
}) {
  const [jobs, setJobs] = useState(initialJobs);
  const [filter, setFilter] = useState(initialFilter);
  const [showDismissed, setShowDismissed] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryErrors, setRetryErrors] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dismissing, setDismissing] = useState(false);
  const [dismissError, setDismissError] = useState<string | null>(null);

  async function refetch(activeFilter: PrintQueueFilter = filter, activeShowDismissed: boolean = showDismissed) {
    const result = await fetchPrintJobsForFilter(activeFilter, activeShowDismissed);
    if (result.ok) setJobs(result.data);
  }

  usePolling(() => refetch(), 10000);

  function handleFilterChange(next: PrintQueueFilter) {
    setFilter(next);
    setSelected(new Set());
    refetch(next, showDismissed);
  }

  function handleShowDismissedChange(next: boolean) {
    setShowDismissed(next);
    setSelected(new Set());
    refetch(filter, next);
  }

  async function handleRetry(id: string) {
    setRetryingId(id);
    setRetryErrors((prev) => {
      const { [id]: _dropped, ...rest } = prev;
      return rest;
    });
    const result = await retryPrintJob(id);
    setRetryingId(null);
    if (!result.ok) {
      setRetryErrors((prev) => ({ ...prev, [id]: result.error }));
      return;
    }
    const updated = result.data;
    setJobs((prev) =>
      !jobMatchesFilter(updated, filter) ? prev.filter((j) => j.id !== id) : prev.map((j) => (j.id === id ? updated : j))
    );
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDismiss(ids: string[]) {
    if (ids.length === 0) return;
    setDismissing(true);
    setDismissError(null);
    const result = await dismissPrintJobs(ids);
    setDismissing(false);
    if (!result.ok) {
      setDismissError(result.error);
      return;
    }
    // Dismissed jobs drop out of the current view unless "show dismissed" is on.
    setSelected(new Set());
    if (showDismissed) {
      const byId = new Map(result.data.map((j) => [j.id, j]));
      setJobs((prev) => prev.map((j) => byId.get(j.id) ?? j));
    } else {
      const dismissedIds = new Set(result.data.map((j) => j.id));
      setJobs((prev) => prev.filter((j) => !dismissedIds.has(j.id)));
    }
  }

  const failedJobIds = jobs.filter((j) => j.status === "FAILED" && !j.dismissedAt).map((j) => j.id);
  const allFailedSelected = failedJobIds.length > 0 && failedJobIds.every((id) => selected.has(id));

  return (
    <div className="p-4">
      <div className="flex gap-2 overflow-x-auto pb-1 mb-3 -mx-1 px-1">
        {PRINT_QUEUE_FILTERS.map((f) => (
          <button
            key={f || "ALL"}
            type="button"
            onClick={() => handleFilterChange(f)}
            className={`shrink-0 min-h-11 text-sm rounded-full px-4 py-2.5 font-medium transition-colors ${
              filter === f ? "bg-cream text-ink" : "bg-ink2 text-cream/70"
            }`}
          >
            {PRINT_QUEUE_FILTER_LABELS[f]}
          </button>
        ))}
      </div>

      {/* Selection controls here are sized for a thumb, like the rest of /pos: every checkbox sits
          in a 44px-tall label (the whole row/box is the tap target, not the 20px box itself), and
          "Select all failed" is a chip like the filter chips above, not a text link. */}
      <label className="flex items-center gap-3 min-h-11 mb-3 text-sm text-cream/60 cursor-pointer">
        <input type="checkbox" checked={showDismissed} onChange={(e) => handleShowDismissedChange(e.target.checked)} className="w-5 h-5 accent-coral" />
        Show dismissed
      </label>

      {failedJobIds.length > 0 && (
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <button
            type="button"
            onClick={() => setSelected(allFailedSelected ? new Set() : new Set(failedJobIds))}
            className="shrink-0 min-h-11 rounded-full border border-sea/40 text-sea active:bg-sea/15 transition-colors px-4 text-sm font-medium"
          >
            {allFailedSelected ? "Clear selection" : `Select all failed (${failedJobIds.length})`}
          </button>
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => handleDismiss([...selected])}
              disabled={dismissing}
              className="shrink-0 min-h-11 rounded-full bg-coral active:bg-coraldeep transition-colors px-4 text-sm font-medium disabled:opacity-60"
            >
              {dismissing ? "Dismissing…" : `Dismiss selected (${selected.size})`}
            </button>
          )}
        </div>
      )}
      {dismissError && <p className="text-xs text-coral mb-4">{dismissError}</p>}

      <div className="space-y-3">
        {jobs.map((job) => {
          const isDismissed = Boolean(job.dismissedAt);
          return (
            <div key={job.id} className={`bg-ink2 border rounded-2xl p-4 ${isDismissed ? "border-cream/5 opacity-60" : "border-cream/10"}`}>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  {job.status === "FAILED" && !isDismissed && (
                    // -m-3 keeps the card's own layout where it was while giving the box a 44x44
                    // tap area (20px box + 12px padding each side).
                    <label className="-m-3 p-3 shrink-0 flex items-center justify-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selected.has(job.id)}
                        onChange={() => toggleSelected(job.id)}
                        className="w-5 h-5 accent-coral"
                        aria-label="Select for bulk dismiss"
                      />
                    </label>
                  )}
                  <span className={`text-xs rounded-full px-3 py-1 shrink-0 ${PRINT_JOB_STATUS_STYLES[job.status]}`}>
                    {PRINT_JOB_STATUS_LABELS[job.status]}
                  </span>
                  {isDismissed && <span className="text-xs text-cream/40 shrink-0">Dismissed</span>}
                </div>
                <span className="text-xs text-cream/50 shrink-0">{PRINT_DOCUMENT_TYPE_LABELS[job.documentType]}</span>
              </div>
              <p className="text-cream text-sm">{job.summary}</p>
              <p className="text-xs text-cream/50 mt-1">
                {job.attempts} attempt{job.attempts === 1 ? "" : "s"}
                <span> · created {formatTimestamp(job.createdAt)}</span>
                {job.lastAttemptAt && <span> · last attempt {formatTimestamp(job.lastAttemptAt)}</span>}
                {job.lastError && <span className="text-coral"> · {job.lastError}</span>}
              </p>
              {isDismissed && job.dismissNote && <p className="text-xs text-cream/40 mt-1">Note: {job.dismissNote}</p>}
              {job.status !== "SENT" && !isDismissed && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRetry(job.id)}
                    disabled={retryingId === job.id}
                    className="flex-1 rounded-xl border border-cream/25 active:border-cream/50 transition-colors py-3 text-sm font-medium disabled:opacity-60"
                  >
                    {retryingId === job.id ? "Retrying…" : "Retry"}
                  </button>
                  {job.status === "FAILED" && (
                    <button
                      type="button"
                      onClick={() => handleDismiss([job.id])}
                      disabled={dismissing}
                      className="flex-1 rounded-xl border border-cream/25 active:border-cream/50 transition-colors py-3 text-sm font-medium disabled:opacity-60"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              )}
              {retryErrors[job.id] && <p className="text-xs text-coral mt-1.5">{retryErrors[job.id]}</p>}
            </div>
          );
        })}
        {jobs.length === 0 && (
          <p className="text-cream/50 text-sm">{emptyPrintQueueText(filter, limited)}</p>
        )}
      </div>
    </div>
  );
}
