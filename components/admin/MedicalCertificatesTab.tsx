"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SickLeaveDialog from "@/components/admin/SickLeaveDialog";
import CertificatePanel from "@/components/admin/CertificatePanel";
import { sickLeaveRange, uncoveredSickDays } from "@/lib/medicalLeave";
import { formatDate, formatTimestamp } from "@/lib/formatDate";
import type { MedicalCertificate, RosterMonth } from "@/lib/types";

// The month's certificates and the sick days that have none, for MANAGER+ and the HR director. Uploading,
// opening and editing are the HR director's and administrators', deleting an administrator's.
export default function MedicalCertificatesTab({
  certificates,
  roster,
  mayHandleFiles,
  mayDelete,
}: {
  certificates: MedicalCertificate[];
  roster: RosterMonth;
  mayHandleFiles: boolean;
  mayDelete: boolean;
}) {
  const router = useRouter();
  const [employeeUserId, setEmployeeUserId] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ employeeUserId: string; from: string; to: string } | null>(null);

  const monthStart = `${roster.year}-${String(roster.month).padStart(2, "0")}-01`;
  // The people of the month's grid, plus anyone a certificate names who is not on it.
  const names = new Map(roster.employees.map((e) => [e.id, e.name]));
  for (const c of certificates) if (!names.has(c.employeeUserId)) names.set(c.employeeUserId, c.employeeName);
  const filterable = [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], "en", { sensitivity: "base" }));

  const shown = certificates.filter((c) => !employeeUserId || c.employeeUserId === employeeUserId);
  const uncovered = uncoveredSickDays(roster.entries).filter((row) => !employeeUserId || row.employeeUserId === employeeUserId);
  const open = certificates.find((c) => c.id === openId) ?? null;

  const period = (c: MedicalCertificate) =>
    c.fromDate === c.toDate ? formatDate(c.fromDate) : `${formatDate(c.fromDate)} – ${formatDate(c.toDate)}`;

  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Employee"
          value={employeeUserId}
          onChange={(e) => setEmployeeUserId(e.target.value)}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        >
          <option value="">All employees</option>
          {filterable.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        {mayHandleFiles && (
          <button
            type="button"
            onClick={() => setUpload({ employeeUserId, from: monthStart, to: monthStart })}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium"
          >
            Upload certificate
          </button>
        )}
      </div>

      <section>
        <p className="eyebrow text-cream/60 mb-2">Certificates touching this month</p>
        {shown.length === 0 ? (
          <p className="text-cream/50 text-sm">No certificates for this month.</p>
        ) : (
          <div className="overflow-x-auto border border-cream/10 rounded-xl">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-cream/40">
                  <th className="px-3 py-2 eyebrow">Employee</th>
                  <th className="px-3 py-2 eyebrow">Dates</th>
                  <th className="px-3 py-2 eyebrow">Files</th>
                  <th className="px-3 py-2 eyebrow">Uploaded</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-t border-cream/10">
                    <td className="px-3 py-2 text-cream">{c.employeeName}</td>
                    <td className="px-3 py-2 text-cream/70 whitespace-nowrap">{period(c)}</td>
                    <td className="px-3 py-2 text-cream/70 tabular-nums">{c.fileCount}</td>
                    <td className="px-3 py-2 text-cream/50">
                      {c.uploadedByName}, {formatTimestamp(c.createdAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={() => setOpenId(c.id)} className="text-sm text-sea hover:text-coral transition-colors">
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <p className="eyebrow text-cream/60 mb-2">MC days without a certificate</p>
        {uncovered.length === 0 ? (
          <p className="text-cream/50 text-sm">None this month.</p>
        ) : (
          <ul className="space-y-2">
            {uncovered.map((row) => (
              <li key={row.employeeUserId} className="bg-amber-400/10 border border-amber-400/30 rounded-xl px-4 py-3">
                <p className="text-cream text-sm mb-1">{row.employeeName}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {row.days.map((day) =>
                    mayHandleFiles ? (
                      <button
                        key={day.date}
                        type="button"
                        title="Attach certificate"
                        onClick={() =>
                          setUpload({
                            employeeUserId: row.employeeUserId,
                            ...sickLeaveRange(roster.entries, row.employeeUserId, day.date),
                          })
                        }
                        className="text-sea hover:text-coral transition-colors underline underline-offset-4"
                      >
                        {formatDate(day.date)} ({day.code})
                      </button>
                    ) : (
                      <span key={day.date} className="text-cream/70">
                        {formatDate(day.date)} ({day.code})
                      </span>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && (
        <CertificatePanel
          key={open.id}
          certificate={open}
          mayHandleFiles={mayHandleFiles}
          mayDelete={mayDelete}
          onClose={() => setOpenId(null)}
        />
      )}

      {upload && (
        <SickLeaveDialog
          mode="certificate"
          employees={roster.employees}
          initial={upload}
          mayHandleFiles={mayHandleFiles}
          onDone={() => {
            setUpload(null);
            router.refresh();
          }}
          onBack={() => setUpload(null)}
        />
      )}
    </div>
  );
}
