"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import PayslipDefaultsDialog from "@/components/admin/PayslipDefaultsDialog";
import UnsavedEditsGuard from "@/components/admin/UnsavedEditsGuard";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { formatTimestamp, formatTimestampDate } from "@/lib/formatDate";
import MoneyField from "@/components/MoneyField";
import { strictMoneyProblem } from "@/lib/moneyInput";
import { formatBaht } from "@/lib/money";
import { PREFILL_TEXT } from "@/lib/payslipProfiles";
import {
  STATUS_LABEL,
  STATUS_MARK,
  UNSAVED_TOTALS_TEXT,
  formFromPayslip,
  hasUnsavedEdits,
  linesOfSide,
  payslipFieldErrors,
  periodLabel,
  totalsView,
  updateBody,
  type PayslipForm,
} from "@/lib/payslips";
import type { Payslip, PayslipLine, PayslipPrefillSource, PayslipSummary } from "@/lib/types";

// One payslip. A draft is edited here and saved whole; the totals under the lines are the SERVER's, from the last save -
// while anything typed has not been saved the box says so instead of showing a stale or a made-up figure. An issued slip
// is read only: it is voided (reason required) or corrected (void + a new draft prefilled from it). A refused save
// keeps what was typed and puts the server's sentence beside the field it names.
type Dialog = "issue" | "delete" | "void" | "correct" | "defaults" | null;

const INPUT = "bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full disabled:opacity-60";

export default function PayslipEditor({
  initial,
  history,
  prefilledFrom = null,
}: {
  initial: Payslip;
  history: PayslipSummary[] | null;
  // Set only when this page was opened by creating the draft: where its content came from.
  prefilledFrom?: PayslipPrefillSource | null;
}) {
  const router = useRouter();
  const [slip, setSlip] = useState(initial);
  const [saved, setSaved] = useState<PayslipForm>(() => formFromPayslip(initial));
  const [form, setForm] = useState<PayslipForm>(() => formFromPayslip(initial));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const editable = slip.status === "DRAFT";
  const unsaved = editable && hasUnsavedEdits(saved, form);
  const totals = totalsView(slip, unsaved);

  function adopt(next: Payslip) {
    setSlip(next);
    const fresh = formFromPayslip(next);
    setSaved(fresh);
    setForm(fresh);
  }

  function setField<K extends "employeeName" | "department" | "position" | "joinDate" | "codeName">(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((e) => {
      if (!(key in e)) return e;
      const { [key]: _gone, ...rest } = e;
      return rest;
    });
  }

  function setLine(id: string, patch: Partial<{ amount: string; note: string }>) {
    setForm((f) => ({ ...f, lines: { ...f.lines, [id]: { ...(f.lines[id] ?? { amount: "", note: "" }), ...patch } } }));
    setFieldErrors((e) => {
      if (!("lines" in e)) return e;
      const { lines: _gone, ...rest } = e;
      return rest;
    });
  }

  const moneyBlocked = strictMoneyProblem(Object.values(form.lines).map((l) => l.amount));

  async function save() {
    if (moneyBlocked) return;
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    setNotice(null);
    const result = await adminRequest<Payslip>(`/payslips/${slip.id}`, adminJsonInit("PATCH", updateBody(slip, form)), "Could not save the payslip.");
    setSaving(false);
    if (!result.ok) {
      // What was typed stays; the sentence goes beside the field it names, the rest above the buttons.
      const fields = payslipFieldErrors(result.body);
      if (Object.keys(fields).length > 0) setFieldErrors(fields);
      else setFormError(result.error);
      return;
    }
    adopt(result.data);
    setNotice("Saved.");
  }

  async function issue(): Promise<string | null> {
    const result = await adminRequest<Payslip>(`/payslips/${slip.id}/issue`, adminJsonInit("POST"), "Could not issue the payslip.");
    if (!result.ok) return result.error;
    adopt(result.data);
    setNotice("Issued. It can no longer be edited.");
    return null;
  }

  async function remove(): Promise<string | null> {
    const result = await adminRequest<{ ok: true }>(`/payslips/${slip.id}`, adminJsonInit("DELETE"), "Could not delete the draft.");
    if (!result.ok) return result.error;
    router.push(`/admin/payslips?period=${slip.period}`);
    return null;
  }

  const income = linesOfSide(slip, "INCOME");
  const deduction = linesOfSide(slip, "DEDUCTION");
  const others = (history ?? []).filter((h) => h.id !== slip.id);

  return (
    <div className="space-y-6">
      <UnsavedEditsGuard dirty={unsaved} />
      <div>
        <Link href={`/admin/payslips?period=${slip.period}`} className="text-xs text-cream/50 hover:text-cream transition-colors">
          ← Payslips, {periodLabel(slip.period)}
        </Link>
        <p className="eyebrow text-sea mt-3 mb-2">Staff</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display italic text-3xl">
            {slip.employeeName} <span className="text-cream/50">· {periodLabel(slip.period)}</span>
          </h1>
          <span className={`inline-flex items-center gap-1.5 rounded-full border border-cream/20 px-2.5 py-0.5 text-xs ${slip.status === "VOID" ? "line-through text-cream/50" : ""}`}>
            <span aria-hidden>{STATUS_MARK[slip.status]}</span>
            {STATUS_LABEL[slip.status]}
          </span>
        </div>
        {slip.status === "ISSUED" && slip.issuedAt && (
          <p className="text-xs text-cream/50 mt-2">
            Issued {formatTimestamp(slip.issuedAt)}
            {slip.issuedByName ? ` by ${slip.issuedByName}` : ""}. An issued payslip is never edited or deleted - if it is wrong, void it or correct it.
          </p>
        )}
        {slip.status === "VOID" && (
          <p className="text-xs text-coral mt-2">
            Void{slip.voidedAt ? ` since ${formatTimestampDate(slip.voidedAt)}` : ""}
            {slip.voidedByName ? ` (${slip.voidedByName})` : ""}: {slip.voidReason}. It stays on record and prints with a VOID mark.
          </p>
        )}
      </div>

      {prefilledFrom && slip.status === "DRAFT" && <p className="text-xs text-cream/50">Prefilled from: {PREFILL_TEXT[prefilledFrom]}.</p>}

      <section className="rounded-xl border border-cream/10 bg-ink2/40 p-5">
        <p className="eyebrow text-cream/60 mb-3">Employee</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={form.employeeName} disabled={!editable} onChange={(v) => setField("employeeName", v)} error={fieldErrors.employeeName} />
          <TextField label="Department" value={form.department} disabled={!editable} onChange={(v) => setField("department", v)} error={fieldErrors.department} maxLength={80} />
          <TextField label="Position" value={form.position} disabled={!editable} onChange={(v) => setField("position", v)} error={fieldErrors.position} maxLength={80} />
          <TextField label="Join date" type="date" value={form.joinDate} disabled={!editable} onChange={(v) => setField("joinDate", v)} error={fieldErrors.joinDate} />
          <TextField label="Code name" value={form.codeName} disabled={!editable} onChange={(v) => setField("codeName", v)} error={fieldErrors.codeName} maxLength={80} />
          <div>
            <span className="eyebrow text-cream/60 block mb-1">Month</span>
            <p className="px-3 py-2 text-sm text-cream/80">{periodLabel(slip.period)}</p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-cream/10 bg-ink2/40 p-5">
        <div className="grid gap-8 md:grid-cols-2">
          <LinesColumn title="Income" lines={income} form={form} editable={editable} onChange={setLine} />
          <LinesColumn title="Deduction" lines={deduction} form={form} editable={editable} onChange={setLine} />
        </div>
        {fieldErrors.lines && <p role="alert" className="text-sm text-coral mt-4">{fieldErrors.lines}</p>}

        <div className="mt-6 border-t border-cream/10 pt-4" aria-live="polite">
          {totals.kind === "unsaved" ? (
            <p className="text-sm text-amber-400">{UNSAVED_TOTALS_TEXT}</p>
          ) : (
            <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-3 text-sm">
              <Total label="Total Income" value={totals.totalIncome} />
              <Total label="Total Deduction" value={totals.totalDeduction} />
              <Total label="Net Income" value={totals.netIncome} strong />
            </dl>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {editable && (
          <>
            <button
              type="button"
              onClick={save}
              disabled={saving || !unsaved || moneyBlocked !== null}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            {moneyBlocked && <span role="alert" className="text-sm text-coral">{moneyBlocked}</span>}
            <button
              type="button"
              onClick={() => setDialog("issue")}
              disabled={saving || unsaved}
              title={unsaved ? "Save your changes first" : undefined}
              className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-5 py-2.5 text-sm disabled:opacity-40"
            >
              Issue
            </button>
            <button
              type="button"
              onClick={() => setDialog("delete")}
              disabled={saving}
              className="rounded-full border border-coral/40 text-coral hover:border-coral transition-colors px-5 py-2.5 text-sm disabled:opacity-40"
            >
              Delete draft
            </button>
          </>
        )}
        {slip.status === "ISSUED" && (
          <>
            <button
              type="button"
              onClick={() => setDialog("correct")}
              className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-5 py-2.5 text-sm"
            >
              Correct
            </button>
            <button
              type="button"
              onClick={() => setDialog("void")}
              className="rounded-full border border-coral/40 text-coral hover:border-coral transition-colors px-5 py-2.5 text-sm"
            >
              Void
            </button>
          </>
        )}
        <Link href={`/admin/payslips/${slip.id}/print`} className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-5 py-2.5 text-sm">
          Print / Save as PDF
        </Link>
        {slip.status !== "VOID" && (
          <button
            type="button"
            onClick={() => setDialog("defaults")}
            disabled={saving || unsaved}
            title={unsaved ? "Save your changes first" : "Keep the details that do not change, and the fixed amounts, on the employee"}
            className="rounded-full border border-cream/20 hover:border-cream/50 transition-colors px-5 py-2.5 text-sm disabled:opacity-40"
          >
            Save as employee defaults
          </button>
        )}
        {unsaved && <span className="text-xs text-cream/50">Printing shows the saved version.</span>}
        {notice && <span role="status" className="text-xs text-cream/70">✓ {notice}</span>}
      </div>
      {formError && <p role="alert" className="text-sm text-coral">{formError}</p>}
      {editable && !unsaved && !notice && <p className="text-xs text-cream/40">Amounts are plain numbers, e.g. 1500 or 1500.50; leave a line empty for nothing (it prints &ldquo;-&rdquo;).</p>}

      <section>
        <p className="eyebrow text-cream/60 mb-2">Earlier payslips</p>
        {history === null ? (
          <p role="alert" className="text-sm text-coral">The employee&rsquo;s other payslips could not be loaded.</p>
        ) : others.length === 0 ? (
          <p className="text-sm text-cream/50">No other payslips for this employee.</p>
        ) : (
          <ul className="text-sm divide-y divide-cream/10 border-y border-cream/10">
            {others.map((h) => (
              <li key={h.id} className="flex items-center gap-4 py-2">
                <Link href={`/admin/payslips/${h.id}`} className="hover:underline w-40">
                  {periodLabel(h.period)}
                </Link>
                <span className={`text-xs ${h.status === "VOID" ? "line-through text-cream/40" : "text-cream/60"}`}>
                  {STATUS_MARK[h.status]} {STATUS_LABEL[h.status]}
                </span>
                <span className={`ml-auto tabular-nums ${h.status === "VOID" ? "text-cream/40 line-through" : ""}`}>{formatBaht(h.netIncome)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog === "issue" && (
        <ConfirmActionDialog
          eyebrow="Issue payslip"
          title={`Issue the payslip of ${slip.employeeName} for ${periodLabel(slip.period)}?`}
          confirmLabel="Issue"
          busyLabel="Issuing…"
          action={issue}
          onDone={() => setDialog(null)}
          onBack={() => setDialog(null)}
        >
          <p className="text-sm text-cream/60">Once issued it is frozen: it cannot be edited or deleted, only voided with a reason.</p>
        </ConfirmActionDialog>
      )}
      {dialog === "delete" && (
        <ConfirmActionDialog
          eyebrow="Delete draft"
          title={`Delete the draft payslip of ${slip.employeeName} for ${periodLabel(slip.period)}?`}
          confirmLabel="Delete draft"
          busyLabel="Deleting…"
          action={remove}
          onDone={() => setDialog(null)}
          onBack={() => setDialog(null)}
        />
      )}
      {dialog === "defaults" && (
        <PayslipDefaultsDialog
          slip={slip}
          onSaved={(message) => {
            setNotice(message);
            setDialog(null);
          }}
          onBack={() => setDialog(null)}
        />
      )}
      {(dialog === "void" || dialog === "correct") && (
        <ReasonDialog
          kind={dialog}
          slip={slip}
          onVoided={(next) => {
            adopt(next);
            setNotice("Voided.");
            setDialog(null);
          }}
          onCorrected={(next) => router.push(`/admin/payslips/${next.id}`)}
          onBack={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function ReasonDialog({
  kind,
  slip,
  onVoided,
  onCorrected,
  onBack,
}: {
  kind: "void" | "correct";
  slip: Payslip;
  onVoided: (slip: Payslip) => void;
  onCorrected: (slip: Payslip) => void;
  onBack: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const correcting = kind === "correct";

  async function confirm() {
    if (reason.trim() === "") {
      setError("A reason is required.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await adminRequest<Payslip>(
      `/payslips/${slip.id}/${kind}`,
      adminJsonInit("POST", { reason: reason.trim() }),
      correcting ? "Could not correct the payslip." : "Could not void the payslip."
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (correcting) onCorrected(result.data);
    else onVoided(result.data);
  }

  return (
    <ConfirmDialog
      eyebrow={correcting ? "Correct payslip" : "Void payslip"}
      title={
        correcting
          ? `Void this payslip and start a corrected draft for ${periodLabel(slip.period)}?`
          : `Void the payslip of ${slip.employeeName} for ${periodLabel(slip.period)}?`
      }
      confirmLabel={correcting ? "Void and start a draft" : "Void"}
      busyLabel="Working…"
      busy={busy}
      error={error}
      onConfirm={confirm}
      onBack={onBack}
    >
      <p className="text-sm text-cream/60">
        {correcting
          ? "The issued slip stays on record as void. The new draft starts with the same details and amounts, ready to edit."
          : "The slip stays on record as void and prints with a VOID mark. A new draft can then be started for that month."}
      </p>
      <label className="block">
        <span className="eyebrow text-cream/60 block mb-1">Reason (required)</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          rows={3}
          disabled={busy}
          className="bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full"
        />
      </label>
    </ConfirmDialog>
  );
}

function TextField({
  label,
  value,
  onChange,
  disabled,
  error,
  type = "text",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  error?: string;
  type?: "text" | "date";
  maxLength?: number;
}) {
  return (
    <label className="block">
      <span className="eyebrow text-cream/60 block mb-1">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={maxLength} className={INPUT} />
      {error && <span role="alert" className="text-xs text-coral mt-1 block">{error}</span>}
    </label>
  );
}

function LinesColumn({
  title,
  lines,
  form,
  editable,
  onChange,
}: {
  title: string;
  lines: PayslipLine[];
  form: PayslipForm;
  editable: boolean;
  onChange: (id: string, patch: Partial<{ amount: string; note: string }>) => void;
}) {
  return (
    <div>
      <p className="eyebrow text-cream/60 mb-3">{title}</p>
      <ul className="space-y-3">
        {lines.map((line) => {
          const typed = form.lines[line.id] ?? { amount: "", note: "" };
          return (
            <li key={line.id} className="grid grid-cols-[1fr_9rem] gap-3 items-start">
              <div>
                <label htmlFor={`amount-${line.id}`} className="text-sm block">
                  {line.label}
                </label>
                {line.allowsNote && (
                  <input
                    aria-label={`${line.label} note`}
                    placeholder="Note, printed after the name"
                    value={typed.note}
                    maxLength={60}
                    disabled={!editable}
                    onChange={(e) => onChange(line.id, { note: e.target.value })}
                    className="mt-1 bg-ink border border-cream/20 rounded-lg px-2 py-1 text-xs w-full disabled:opacity-60"
                  />
                )}
              </div>
              <div>
                <MoneyField
                  strict
                  id={`amount-${line.id}`}
                  value={typed.amount}
                  placeholder="-"
                  disabled={!editable}
                  onValueChange={(v) => onChange(line.id, { amount: v })}
                  className="bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full text-right tabular-nums disabled:opacity-60"
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between sm:block">
      <dt className="text-cream/60 text-xs">{label}</dt>
      <dd className={`tabular-nums ${strong ? "font-semibold text-base" : ""}`}>{formatBaht(value)}</dd>
    </div>
  );
}
