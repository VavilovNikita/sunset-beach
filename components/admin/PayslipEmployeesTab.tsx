"use client";

import { useState } from "react";
import { closeOnBackdrop } from "@/lib/backdrop";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { formatDate } from "@/lib/formatDate";
import MoneyField from "@/components/MoneyField";
import { normalizeMoneyInput, moneyProblem } from "@/lib/moneyInput";
import { fixedAmountsSummary, formFromProfile, profileDirty, profileInput, profileRows, type ProfileForm, type ProfileRow } from "@/lib/payslipProfiles";
import { payslipFieldErrors } from "@/lib/payslips";
import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import type { PayslipProfile, PayslipProfileOverview } from "@/lib/types";

// The Employees tab: what stays the same from one payslip of an employee to the next - the name as printed, department,
// position, join date, code name and the standard amounts of the template's lines. A new payslip starts from it. The
// amounts are typed inputs, never a total: nothing here is added up. A refused save keeps what was typed and the
// server's sentence goes beside its field.
const INPUT = "bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full disabled:opacity-60";

export default function PayslipEmployeesTab({ initial }: { initial: PayslipProfileOverview }) {
  const [overview, setOverview] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = overview.employees.find((e) => e.employeeUserId === openId) ?? null;

  function saved(next: PayslipProfile) {
    setOverview((o) => ({ ...o, employees: o.employees.map((e) => (e.employeeUserId === next.employeeUserId ? next : e)) }));
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-cream/60">
        Details and fixed amounts kept for each employee. A new payslip &mdash; and &ldquo;Prepare month&rdquo; &mdash; starts from them; amounts
        left empty (a service charge, a tip) are typed every month. Payslips already made are never changed by what is saved here.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="eyebrow text-cream/50 text-left">
              <th className="py-2 pr-4 font-normal">Employee</th>
              <th className="py-2 pr-4 font-normal">Department</th>
              <th className="py-2 pr-4 font-normal">Position</th>
              <th className="py-2 pr-4 font-normal">Join date</th>
              <th className="py-2 pr-4 font-normal">Code name</th>
              <th className="py-2 pr-4 font-normal">Fixed amounts</th>
              <th className="py-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            {overview.employees.map((e) => (
              <tr key={e.employeeUserId} className={`border-t border-cream/10 ${e.active ? "" : "opacity-50"}`}>
                <td className="py-2.5 pr-4">
                  <button type="button" onClick={() => setOpenId(e.employeeUserId)} className="hover:underline text-left">
                    {e.employeeName}
                  </button>
                  {!e.active && <span className="ml-2 text-xs text-cream/50">inactive</span>}
                  {e.displayName && e.displayName !== e.employeeName && <span className="block text-xs text-cream/50">printed as {e.displayName}</span>}
                </td>
                <td className="py-2.5 pr-4 text-cream/70">{e.department ?? "—"}</td>
                <td className="py-2.5 pr-4 text-cream/70">{e.position ?? "—"}</td>
                <td className="py-2.5 pr-4 text-cream/70">{e.joinDate ? formatDate(e.joinDate) : "—"}</td>
                <td className="py-2.5 pr-4 text-cream/70">{e.codeName ?? "—"}</td>
                <td className="py-2.5 pr-4 text-cream/70">{fixedAmountsSummary(e)}</td>
                <td className="py-2.5 text-right whitespace-nowrap">
                  <button type="button" onClick={() => setOpenId(e.employeeUserId)} className="text-cream/70 hover:text-cream transition-colors">
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {overview.employees.length === 0 && <p className="text-sm text-cream/60">No employees yet.</p>}
      {open && <ProfilePanel key={open.employeeUserId} overview={overview} profile={open} onSaved={saved} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function ProfilePanel({
  overview,
  profile,
  onSaved,
  onClose,
}: {
  overview: PayslipProfileOverview;
  profile: PayslipProfile;
  onSaved: (next: PayslipProfile) => void;
  onClose: () => void;
}) {
  const [current, setCurrent] = useState(profile);
  const [savedForm, setSavedForm] = useState<ProfileForm>(() => formFromProfile(profile));
  const [form, setForm] = useState<ProfileForm>(() => formFromProfile(profile));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useCloseOnBrowserBack(true, () => {
    if (!saving) onClose();
  });

  const dirty = profileDirty(savedForm, form);

  function setText(key: "displayName" | "department" | "position" | "joinDate" | "codeName", value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setNotice(null);
    setFieldErrors((e) => {
      if (!(key in e)) return e;
      const { [key]: _gone, ...rest } = e;
      return rest;
    });
  }

  function setAmount(key: string, value: string) {
    setForm((f) => ({ ...f, amounts: { ...f.amounts, [key]: normalizeMoneyInput(value) } }));
    setNotice(null);
    setFieldErrors((e) => {
      if (!("standardLines" in e)) return e;
      const { standardLines: _gone, ...rest } = e;
      return rest;
    });
  }

  const moneyBlocked = moneyProblem(Object.values(form.amounts));

  async function save() {
    if (moneyBlocked) return;
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    setNotice(null);
    const result = await adminRequest<PayslipProfile>(
      `/payslips/profiles/${encodeURIComponent(current.employeeUserId)}`,
      adminJsonInit("PUT", profileInput(form)),
      "Could not save the employee's defaults."
    );
    setSaving(false);
    if (!result.ok) {
      // What was typed stays; the server's sentence goes beside the field it names.
      const fields = payslipFieldErrors(result.body);
      if (Object.keys(fields).length > 0) setFieldErrors(fields);
      else setFormError(result.error);
      return;
    }
    setCurrent(result.data);
    const fresh = formFromProfile(result.data);
    setSavedForm(fresh);
    setForm(fresh);
    onSaved(result.data);
    setNotice("Saved. Payslips already made are unchanged.");
  }

  const income = profileRows(overview, current, "INCOME");
  const deduction = profileRows(overview, current, "DEDUCTION");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60 p-4" {...closeOnBackdrop(saving ? undefined : onClose)}>
      <div
        role="dialog" aria-busy={saving}
        aria-modal="true"
        className="bg-ink2 border border-cream/10 rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-y-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="eyebrow text-sea mb-1">Employee defaults{current.active ? "" : " · inactive"}</p>
        <h2 className="font-display italic text-2xl mb-4">{current.employeeName}</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name as printed" value={form.displayName} onChange={(v) => setText("displayName", v)} error={fieldErrors.displayName} placeholder={current.employeeName} />
          <TextField label="Department" value={form.department} onChange={(v) => setText("department", v)} error={fieldErrors.department} />
          <TextField label="Position" value={form.position} onChange={(v) => setText("position", v)} error={fieldErrors.position} />
          <TextField label="Join date" type="date" value={form.joinDate} onChange={(v) => setText("joinDate", v)} error={fieldErrors.joinDate} />
          <TextField label="Code name" value={form.codeName} onChange={(v) => setText("codeName", v)} error={fieldErrors.codeName} />
        </div>

        <p className="eyebrow text-cream/60 mt-6 mb-1">Fixed amounts</p>
        <p className="text-xs text-cream/50 mb-3">
          Type an amount for a line that is the same every month. If anything is typed here, a new payslip takes these amounts and every other line
          starts empty. Leave a line empty for no fixed amount.
        </p>
        <div className="grid gap-8 md:grid-cols-2">
          <AmountsColumn title="Income" rows={income} form={form} onChange={setAmount} />
          <AmountsColumn title="Deduction" rows={deduction} form={form} onChange={setAmount} />
        </div>
        {fieldErrors.standardLines && <p role="alert" className="text-sm text-coral mt-4">{fieldErrors.standardLines}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty || moneyBlocked !== null}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onClose} disabled={saving} className="text-sm text-cream/60 hover:text-cream transition-colors px-2 disabled:opacity-50">
            {dirty ? "Close without saving" : "Close"}
          </button>
          {notice && <span role="status" className="text-xs text-cream/70">✓ {notice}</span>}
        </div>
        {moneyBlocked && <p role="alert" className="text-sm text-coral mt-3">{moneyBlocked}</p>}
        {formError && <p role="alert" className="text-sm text-coral mt-3">{formError}</p>}
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  error,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: "text" | "date";
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="eyebrow text-cream/60 block mb-1">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} maxLength={type === "text" ? 80 : undefined} placeholder={placeholder} className={INPUT} />
      {error && <span role="alert" className="text-xs text-coral mt-1 block">{error}</span>}
    </label>
  );
}

function AmountsColumn({
  title,
  rows,
  form,
  onChange,
}: {
  title: string;
  rows: ProfileRow[];
  form: ProfileForm;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <div>
      <p className="eyebrow text-cream/60 mb-3">{title}</p>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.key} className="grid grid-cols-[1fr_9rem] gap-3 items-start">
            <label htmlFor={`std-${row.key}`} className="text-sm">
              {row.label}
              {!row.inTemplate && <span className="block text-xs text-amber-400">not in the template - ignored</span>}
            </label>
            <div>
              <MoneyField
                id={`std-${row.key}`}
                value={form.amounts[row.key] ?? ""}
                placeholder="-"
                onValueChange={(v) => onChange(row.key, v)}
                className="bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm w-full text-right tabular-nums"
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
