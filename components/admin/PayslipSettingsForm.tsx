"use client";

import { useState } from "react";
import UnsavedEditsGuard from "@/components/admin/UnsavedEditsGuard";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { formatTimestamp } from "@/lib/formatDate";
import { moveTemplateLine, templateChanged, templateFormFrom, templateInput, templateProblem, type PayslipTemplateForm } from "@/lib/payslips";
import { useSavedNotice } from "@/lib/useSavedNotice";
import type { PayslipSettings, PayslipTemplateLine } from "@/lib/types";

// The payslip template: four texts and the two ordered lists of lines (add, rename, reorder, remove). Saved in one PUT;
// what shows afterwards is the server's own copy. An existing payslip never changes with it.
type ListKey = "incomeLines" | "deductionLines";

const INPUT = "bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full";

export default function PayslipSettingsForm({ initial }: { initial: PayslipSettings }) {
  const [saved, setSaved] = useState<PayslipTemplateForm>(() => templateFormFrom(initial));
  const [form, setForm] = useState<PayslipTemplateForm>(() => templateFormFrom(initial));
  const [updatedAt, setUpdatedAt] = useState(initial.updatedAt);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, showNotice, clearNotice] = useSavedNotice();

  const changed = templateChanged(saved, form);

  function setText(key: "title" | "companyNameTh" | "addressTh" | "addressEn", value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function setList(key: ListKey, update: (lines: PayslipTemplateLine[]) => PayslipTemplateLine[]) {
    setForm((f) => ({ ...f, [key]: update(f[key]) }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const problem = templateProblem(form);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    clearNotice();
    const result = await adminRequest<PayslipSettings>("/settings/payslip", adminJsonInit("PUT", templateInput(form)), "Could not save the payslip template.");
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const fresh = templateFormFrom(result.data);
    setSaved(fresh);
    setForm(templateFormFrom(result.data));
    setUpdatedAt(result.data.updatedAt);
    showNotice("Saved.");
  }

  return (
    <form onSubmit={save} noValidate className="space-y-6">
      <UnsavedEditsGuard dirty={changed} />
      <section className="rounded-xl border border-cream/10 bg-ink2/40 p-5 space-y-4">
        <p className="eyebrow text-cream/60">Printed at the top</p>
        <TextRow label="Title" value={form.title} onChange={(v) => setText("title", v)} maxLength={120} />
        <TextRow label="Company name (Thai)" value={form.companyNameTh} onChange={(v) => setText("companyNameTh", v)} maxLength={160} />
        <TextRow label="Address (Thai)" value={form.addressTh} onChange={(v) => setText("addressTh", v)} maxLength={300} />
        <TextRow label="Address (English)" value={form.addressEn} onChange={(v) => setText("addressEn", v)} maxLength={300} />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <ListEditor title="Income lines" lines={form.incomeLines} onChange={(u) => setList("incomeLines", u)} />
        <ListEditor title="Deduction lines" lines={form.deductionLines} onChange={(u) => setList("deductionLines", u)} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving || !changed}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save template"}
        </button>
        {notice && <span role="status" className="text-xs text-cream/70">✓ {notice}</span>}
        <span className="text-xs text-cream/40">Last saved {formatTimestamp(updatedAt)}.</span>
      </div>
      {error && <p role="alert" className="text-sm text-coral">{error}</p>}
    </form>
  );
}

function TextRow({ label, value, onChange, maxLength }: { label: string; value: string; onChange: (v: string) => void; maxLength: number }) {
  return (
    <label className="block">
      <span className="eyebrow text-cream/60 block mb-1">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} className={INPUT} />
    </label>
  );
}

function ListEditor({ title, lines, onChange }: { title: string; lines: PayslipTemplateLine[]; onChange: (update: (lines: PayslipTemplateLine[]) => PayslipTemplateLine[]) => void }) {
  return (
    <section className="rounded-xl border border-cream/10 bg-ink2/40 p-5">
      <p className="eyebrow text-cream/60 mb-3">{title}</p>
      <ul className="space-y-2">
        {lines.map((line, i) => (
          <li key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              aria-label={`${title}, line ${i + 1} name`}
              value={line.label}
              maxLength={60}
              onChange={(e) => onChange((ls) => ls.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))}
              className="bg-ink border border-cream/20 rounded-lg px-2 py-1.5 text-sm flex-1 basis-full sm:basis-0 min-w-0"
            />
            <label className="flex items-center gap-1 text-xs text-cream/60 whitespace-nowrap" title="A line of this name may carry a short note printed after it">
              <input
                type="checkbox"
                checked={line.allowsNote}
                onChange={(e) => onChange((ls) => ls.map((l, j) => (j === i ? { ...l, allowsNote: e.target.checked } : l)))}
              />
              note
            </label>
            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => onChange((ls) => moveTemplateLine(ls, i, -1))} className="w-7 h-7 rounded border border-cream/20 text-xs disabled:opacity-30">
              ↑
            </button>
            <button type="button" aria-label="Move down" disabled={i === lines.length - 1} onClick={() => onChange((ls) => moveTemplateLine(ls, i, 1))} className="w-7 h-7 rounded border border-cream/20 text-xs disabled:opacity-30">
              ↓
            </button>
            <button type="button" aria-label="Remove line" onClick={() => onChange((ls) => ls.filter((_, j) => j !== i))} className="w-7 h-7 rounded border border-coral/40 text-coral text-xs">
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={lines.length >= 20}
        onClick={() => onChange((ls) => [...ls, { label: "", allowsNote: false }])}
        className="mt-3 text-sm text-cream/70 hover:text-cream transition-colors disabled:opacity-40"
      >
        + Add a line
      </button>
    </section>
  );
}
