"use client";

import { formatBaht } from "@/lib/money";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { formatTimestampDate } from "@/lib/formatDate";
import { STATUS_LABEL, STATUS_MARK, draftsToIssue, latestPeriod, periodLabel, shiftPeriod, printableOfMonth } from "@/lib/payslips";
import type { Payslip, PayslipIssueAllResult, PayslipSummary } from "@/lib/types";

// The month's payslips: one row each with the server's net income, "New payslip", "Prepare month", "Issue all drafts" and
// "Print all".
// The month is the page's ?period= (a server fetch per month), the list below it is refetched after an action that
// creates slips. Net Income is always the server's figure.
export default function PayslipsBoard({
  period,
  currentPeriod,
  initialSlips,
  employees,
}: {
  period: string;
  currentPeriod: string;
  initialSlips: PayslipSummary[];
  // null = the list of employees could not be loaded (said so, never an empty-looking picker).
  employees: { id: string; name: string }[] | null;
}) {
  const router = useRouter();
  const [slips, setSlips] = useState(initialSlips);
  const [employeeId, setEmployeeId] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [prepareMessage, setPrepareMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const [issuing, setIssuing] = useState(false);
  const [issued, setIssued] = useState<(PayslipIssueAllResult & { reloadError: string | null }) | null>(null);

  const drafts = draftsToIssue(slips);
  const newest = latestPeriod(currentPeriod);
  const goTo = (target: string) => router.push(`/admin/payslips?period=${target}`);
  const printable = printableOfMonth(slips).length;

  async function createSlip() {
    if (!employeeId) {
      setCreateError("Choose an employee first.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    const result = await adminRequest<Payslip>("/payslips", adminJsonInit("POST", { employeeUserId: employeeId, period }), "Could not start the payslip.");
    if (!result.ok) {
      setCreating(false);
      setCreateError(result.error);
      return;
    }
    // Where the draft came from is said once on the editor it opens (a query, so a reload does not repeat it as news).
    const from = result.data.prefilledFrom ? `?prefilled=${result.data.prefilledFrom}` : "";
    router.push(`/admin/payslips/${result.data.id}${from}`);
  }

  // The list is read again rather than patched: what is shown is what the server holds. Returns the failure, if any.
  async function reload(): Promise<string | null> {
    const fresh = await adminRequest<PayslipSummary[]>(`/payslips?period=${encodeURIComponent(period)}`, undefined, "Could not reload the list.");
    if (!fresh.ok) return fresh.error;
    setSlips(fresh.data);
    return null;
  }

  // Every draft of the month, by the same rule as Issue on a slip. The number confirmed travels along: if the drafts
  // changed meanwhile nothing is issued, the list is read again and the dialog then names the new number.
  async function issueAll(): Promise<string | null> {
    const result = await adminRequest<PayslipIssueAllResult>(
      "/payslips/issue-all",
      adminJsonInit("POST", { period, expectedDrafts: drafts.count }),
      "Could not issue the payslips."
    );
    const reloadError = await reload();
    // A dropped answer may have issued them: the reloaded list, not a guess, says which are still drafts.
    if (!result.ok) return result.status === 0 ? `${result.error} Some payslips may already be issued: the list shows which.` : result.error;
    setIssued({ ...result.data, reloadError });
    return null;
  }

  async function prepareMonth() {
    setPreparing(true);
    setPrepareMessage(null);
    setIssued(null);
    const result = await adminRequest<{ created: PayslipSummary[] }>("/payslips/prepare", adminJsonInit("POST", { period }), "Could not prepare the month.");
    if (!result.ok) {
      setPreparing(false);
      setPrepareMessage({ tone: "error", text: result.error });
      return;
    }
    const created = result.data.created.length;
    const reloadError = await reload();
    setPreparing(false);
    setPrepareMessage(
      reloadError
        ? { tone: "error", text: `${created} draft${created === 1 ? "" : "s"} created, but the list could not be reloaded - ${reloadError}` }
        : {
            tone: "ok",
            text:
              created === 0
                ? "Nothing to prepare: everyone who had a payslip last month or has employee defaults already has one for this month."
                : `${created} draft${created === 1 ? "" : "s"} created from last month's payslips and employee defaults.`,
          }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => goTo(shiftPeriod(period, -1))}
          aria-label="Previous month"
          className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors w-9 h-9"
        >
          ‹
        </button>
        <h2 className="font-display italic text-2xl min-w-[11rem] text-center">{periodLabel(period)}</h2>
        <button
          type="button"
          onClick={() => goTo(shiftPeriod(period, 1))}
          disabled={period >= newest}
          aria-label="Next month"
          className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors w-9 h-9 disabled:opacity-30"
        >
          ›
        </button>
        {period !== currentPeriod && (
          <button type="button" onClick={() => goTo(currentPeriod)} className="text-xs text-cream/60 hover:text-cream transition-colors">
            This month
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={prepareMonth}
            disabled={preparing}
            className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-4 py-2 text-sm disabled:opacity-50"
          >
            {preparing ? "Preparing…" : "Prepare month"}
          </button>
          <button
            type="button"
            onClick={() => {
              setIssued(null);
              setPrepareMessage(null);
              setIssuing(true);
            }}
            disabled={drafts.count === 0 || preparing}
            className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-4 py-2 text-sm disabled:opacity-50"
          >
            Issue all drafts{drafts.count > 0 ? ` (${drafts.count})` : ""}
          </button>
          {printable > 0 ? (
            <Link href={`/admin/payslips/print?period=${period}`} className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-4 py-2 text-sm">
              Print all ({printable})
            </Link>
          ) : (
            <span className="rounded-full border border-cream/10 px-4 py-2 text-sm text-cream/30" aria-disabled="true">
              Print all
            </span>
          )}
        </div>
      </div>
      {prepareMessage && (
        <p role={prepareMessage.tone === "error" ? "alert" : "status"} className={`text-sm ${prepareMessage.tone === "error" ? "text-coral" : "text-cream/70"}`}>
          {prepareMessage.text}
        </p>
      )}
      {issued && (
        <div className="text-sm space-y-1">
          <p role="status" className="text-cream/70">
            {issued.issuedCount} payslip{issued.issuedCount === 1 ? "" : "s"} issued for {periodLabel(period)}.
          </p>
          {issued.failed.length > 0 && (
            <div role="alert" className="text-coral">
              <p>{issued.failed.length} could not be issued and stay drafts:</p>
              <ul className="list-disc pl-5">
                {issued.failed.map((f) => (
                  <li key={f.id}>
                    <Link href={`/admin/payslips/${f.id}`} className="underline underline-offset-4">
                      {f.employeeName}
                    </Link>
                    : {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {issued.reloadError && <p role="alert" className="text-coral">The list below is from before: {issued.reloadError}</p>}
        </div>
      )}
      {issuing && (
        <ConfirmActionDialog
          eyebrow="Issue all drafts"
          title={`Issue ${drafts.count} payslip${drafts.count === 1 ? "" : "s"} for ${periodLabel(period)}?`}
          confirmLabel={`Issue ${drafts.count}`}
          busyLabel="Issuing…"
          action={issueAll}
          onDone={() => setIssuing(false)}
          onBack={() => setIssuing(false)}
        >
          <p className="text-sm text-cream/60">Once issued they are frozen: they cannot be edited or deleted, only voided with a reason.</p>
          {drafts.zeroNet.length > 0 && (
            <p className="text-sm text-amber-400">
              Net income is zero for {drafts.zeroNet.join(", ")}. Check that {drafts.zeroNet.length === 1 ? "this draft was" : "these drafts were"} filled in.
            </p>
          )}
        </ConfirmActionDialog>
      )}

      <section className="rounded-xl border border-cream/10 bg-ink2/40 p-4">
        <p className="eyebrow text-cream/60 mb-2">New payslip for {periodLabel(period)}</p>
        {employees === null ? (
          <p role="alert" className="text-sm text-coral">The list of employees could not be loaded. Reload the page to try again.</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Employee"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm min-w-[14rem]"
            >
              <option value="">Choose an employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={createSlip}
              disabled={creating}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-50"
            >
              {creating ? "Starting…" : "New payslip"}
            </button>
          </div>
        )}
        {createError && <p role="alert" className="text-sm text-coral mt-2">{createError}</p>}
        <p className="text-xs text-cream/40 mt-2">
          The new draft starts from the employee&rsquo;s defaults (Employees tab), then their latest payslip, then the user record. With fixed amounts
          saved it takes those and leaves every other line empty; otherwise it takes the latest payslip&rsquo;s amounts.
        </p>
      </section>

      {slips.length === 0 ? (
        <p className="text-sm text-cream/60">No payslips for {periodLabel(period)} yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full lg:min-w-max text-sm">
            <thead>
              <tr className="eyebrow text-cream/50 text-left">
                <th className="py-2 pr-4 font-normal">Employee</th>
                <th className="hidden lg:table-cell py-2 pr-4 font-normal">Department</th>
                <th className="py-2 pr-4 font-normal">Status</th>
                <th className="py-2 pr-4 font-normal text-right">Net Income</th>
                <th className="py-2 font-normal" />
              </tr>
            </thead>
            <tbody>
              {slips.map((s) => (
                <tr key={s.id} className="border-t border-cream/10">
                  <td className="py-2.5 pr-4">
                    <Link href={`/admin/payslips/${s.id}`} className="hover:underline">
                      {s.employeeName}
                    </Link>
                  </td>
                  <td className="hidden lg:table-cell py-2.5 pr-4 text-cream/70">{s.department ?? "—"}</td>
                  <td className="py-2.5 pr-4">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border border-cream/20 px-2.5 py-0.5 text-xs ${s.status === "VOID" ? "line-through text-cream/50" : ""}`}>
                      <span aria-hidden>{STATUS_MARK[s.status]}</span>
                      {STATUS_LABEL[s.status]}
                    </span>
                    {s.issuedAt && s.status !== "DRAFT" && <span className="block lg:inline lg:ml-2 text-xs text-cream/40">{formatTimestampDate(s.issuedAt)}</span>}
                  </td>
                  <td className={`py-2.5 pr-4 text-right tabular-nums ${s.status === "VOID" ? "text-cream/40 line-through" : ""}`}>{formatBaht(s.netIncome)}</td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <Link href={`/admin/payslips/${s.id}`} className="text-cream/70 hover:text-cream transition-colors mr-4">
                      {s.status === "DRAFT" ? "Edit" : "Open"}
                    </Link>
                    <Link href={`/admin/payslips/${s.id}/print`} className="text-cream/70 hover:text-cream transition-colors">
                      Print
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
