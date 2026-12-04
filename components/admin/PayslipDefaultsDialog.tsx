"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import { defaultFixedKeys, fixedLinesBody, profileKey } from "@/lib/payslipProfiles";
import { formatSlipAmount, linesOfSide, payslipFieldErrors } from "@/lib/payslips";
import type { Payslip, PayslipProfile, PayslipProfileOverview } from "@/lib/types";

// "Save as employee defaults" on a payslip: the slip's name, department, position, join date and code name are kept on
// the employee, and so are the amounts of the lines ticked "fixed every month". The amounts shown are the slip's
// saved ones as the server sent them. Lines already in the employee's defaults are ticked at first.
export default function PayslipDefaultsDialog({ slip, onSaved, onBack }: { slip: Payslip; onSaved: (message: string) => void; onBack: () => void }) {
  const [ticked, setTicked] = useState<Set<string> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The employee's current defaults decide what is ticked; a failed read says so instead of ticking nothing silently.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await adminRequest<PayslipProfileOverview>("/payslips/profiles", undefined, "Could not read the employee's defaults.");
      if (cancelled) return;
      if (!result.ok) {
        setLoadError(result.error);
        return;
      }
      const mine: PayslipProfile | null = result.data.employees.find((e) => e.employeeUserId === slip.employeeUserId) ?? null;
      setTicked(new Set(defaultFixedKeys(slip, mine?.hasProfile ? mine : null)));
    })();
    return () => {
      cancelled = true;
    };
  }, [slip]);

  function toggle(key: string) {
    setTicked((current) => {
      const next = new Set(current ?? []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function confirm() {
    if (!ticked) return;
    setBusy(true);
    setError(null);
    const result = await adminRequest<PayslipProfile>(
      `/payslips/${slip.id}/save-as-profile`,
      adminJsonInit("POST", fixedLinesBody(slip, ticked)),
      "Could not save the employee's defaults."
    );
    setBusy(false);
    if (!result.ok) {
      setError(Object.values(payslipFieldErrors(result.body)).join(" ") || result.error);
      return;
    }
    onSaved("Saved as employee defaults.");
  }

  const columns = [
    { title: "Income", lines: linesOfSide(slip, "INCOME") },
    { title: "Deduction", lines: linesOfSide(slip, "DEDUCTION") },
  ];

  return (
    <ConfirmDialog
      eyebrow="Employee defaults"
      title={`Keep what stays the same for ${slip.employeeName}?`}
      confirmLabel="Save as employee defaults"
      busyLabel="Saving…"
      busy={busy || (ticked === null && loadError === null)}
      error={error ?? loadError}
      onConfirm={() => {
        if (ticked) confirm();
      }}
      onBack={onBack}
    >
      <p className="text-sm text-cream/60">
        The name, department, position, join date and code name on this payslip will be saved too. The next payslip starts from them, and from the
        amounts of the lines ticked here; every other line starts empty.
      </p>
      {ticked && (
        <div className="space-y-3 max-h-[40vh] overflow-y-auto">
          {columns.map((col) => (
            <fieldset key={col.title}>
              <legend className="eyebrow text-cream/60 mb-1">{col.title} - fixed every month</legend>
              <ul className="space-y-1">
                {col.lines.map((line) => {
                  const key = profileKey(line.side, line.label);
                  return (
                    <li key={line.id}>
                      <label className="flex items-center gap-3 text-sm cursor-pointer">
                        <input type="checkbox" checked={ticked.has(key)} disabled={busy} onChange={() => toggle(key)} className="accent-coral" />
                        <span className="flex-1">{line.label}</span>
                        <span className="tabular-nums text-cream/70">{formatSlipAmount(line.amount)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}
        </div>
      )}
    </ConfirmDialog>
  );
}
