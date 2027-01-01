"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import FilePickerButton from "@/components/FilePickerButton";
import { createMedicalCertificate, recordMedicalLeave } from "@/lib/medicalCertificateClient";
import { getRosterMonth } from "@/lib/rosterClient";
import {
  CERTIFICATE_ACCEPT,
  certificateCodes,
  filesProblem,
  medicalFormError,
  monthsOfPeriod,
  noteProblem,
  periodProblem,
  sickLeavePreview,
  type MedicalFormError,
  type MedicalFormField,
} from "@/lib/medicalLeave";
import { formatDate } from "@/lib/formatDate";
import type { RosterEmployee, RosterEntry, ShiftCode } from "@/lib/types";

// One dialog for the two ways paperwork about an illness arrives:
//
// - "record": make a period sick leave (POST /roster/medical-leave), with the certificate if it is already
//   here. It lists beforehand which days change and that a shift there is replaced, a locked one too.
// - "certificate": file a certificate for a period (POST /medical-certificates) - "Attach certificate" on a
//   day and "Upload certificate" on the Medical certificates tab. No roster day changes.
//
// Files and the note are offered only to who may add them (the HR director and administrators); a manager
// records the days. The server checks everything again and its refusal shows beside the field it names.
export default function SickLeaveDialog({
  mode,
  employees,
  shiftCodes,
  initial,
  mayHandleFiles,
  onDone,
  onBack,
}: {
  mode: "record" | "certificate";
  employees: RosterEmployee[];
  // Needed in "record" mode only.
  shiftCodes?: ShiftCode[];
  initial: { employeeUserId: string; from: string; to: string };
  mayHandleFiles: boolean;
  onDone: () => void;
  onBack: () => void;
}) {
  const record = mode === "record";
  const [employeeUserId, setEmployeeUserId] = useState(initial.employeeUserId);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [chosenCodeId, setChosenCodeId] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MedicalFormError | null>(null);

  const employee = employees.find((e) => e.id === employeeUserId) ?? null;
  // A deactivated employee gets no new shift, but their certificate can still be filed.
  const choosable = employees.filter((e) => !record || e.active || e.id === initial.employeeUserId);
  const codes = record ? certificateCodes(shiftCodes ?? [], employee?.staffArea ?? null) : [];
  // Preselected when there is only one; a choice that is no longer offered (another department) is dropped.
  const code = codes.find((c) => c.id === chosenCodeId) ?? (codes.length === 1 ? codes[0] : null);

  // The roster of the months the period touches, for the list of days that will change.
  const monthsKey = record ? monthsOfPeriod(from, to).map((m) => `${m.year}-${m.month}`).join(",") : "";
  const [roster, setRoster] = useState<{ key: string; entries: RosterEntry[] | null; error: string | null }>({
    key: "",
    entries: null,
    error: null,
  });
  useEffect(() => {
    if (!monthsKey) return;
    let stale = false;
    const months = monthsKey.split(",").map((k) => k.split("-").map(Number));
    Promise.all(months.map(([year, month]) => getRosterMonth(year, month))).then((results) => {
      if (stale) return;
      const failed = results.find((r) => !r.ok);
      setRoster(
        failed && !failed.ok
          ? { key: monthsKey, entries: null, error: failed.error }
          : { key: monthsKey, entries: results.flatMap((r) => (r.ok ? r.data.entries : [])), error: null }
      );
    });
    return () => {
      stale = true;
    };
  }, [monthsKey]);

  const rosterReady = roster.key === monthsKey;
  const preview = record && code && rosterReady && roster.entries ? sickLeavePreview(roster.entries, employeeUserId, from, to, code) : null;
  const changing = preview?.filter((d) => d.change !== "same") ?? [];
  const replacing = changing.filter((d) => d.change === "replace").length;

  function localProblem(): MedicalFormError | null {
    if (!employeeUserId) return { field: "employeeUserId", message: "Choose the employee." };
    const period = periodProblem(from, to);
    if (period) return period;
    if (record && !code) return { field: "shiftCodeId", message: "Choose the code." };
    const badFiles = filesProblem(files);
    if (badFiles) return { field: "files", message: badFiles };
    const badNote = noteProblem(note);
    if (badNote) return { field: "note", message: badNote };
    if (!record && files.length === 0) return { field: "files", message: "Choose at least one file." };
    if (note.trim() && files.length === 0) {
      return { field: "note", message: "The note is kept with the certificate - attach a file, or leave the note empty." };
    }
    return null;
  }

  async function handleConfirm() {
    const problem = localProblem();
    setError(problem);
    if (problem) return;
    setBusy(true);
    const result = record
      ? await recordMedicalLeave({ employeeUserId, fromDate: from, toDate: to, shiftCodeId: code!.id }, { note, files })
      : await createMedicalCertificate({ employeeUserId, fromDate: from, toDate: to }, { note, files });
    setBusy(false);
    if (!result.ok) {
      setError(medicalFormError(result.error, result.body));
      return;
    }
    onDone();
  }

  const livePeriod = periodProblem(from, to);
  const beside = (field: MedicalFormField) => (error?.field === field ? <p className="text-sm text-coral mt-1">{error.message}</p> : null);
  const input = "w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral";

  return (
    <ConfirmDialog
      eyebrow={record ? "Sick leave" : "Medical certificates"}
      title={record ? "Record sick leave" : "Upload certificate"}
      confirmLabel={record ? "Record sick leave" : "Upload certificate"}
      busyLabel="Saving…"
      busy={busy}
      error={error && error.field === null ? error.message : null}
      onConfirm={handleConfirm}
      onBack={onBack}
    >
      <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
        <div>
          <label className="eyebrow text-cream/60 block mb-1" htmlFor="sick-employee">
            Employee
          </label>
          <select id="sick-employee" value={employeeUserId} onChange={(e) => setEmployeeUserId(e.target.value)} className={input}>
            {!employeeUserId && <option value="">Choose…</option>}
            {choosable.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
                {e.active ? "" : " (deactivated)"}
              </option>
            ))}
          </select>
          {beside("employeeUserId")}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="eyebrow text-cream/60 block mb-1" htmlFor="sick-from">
              From
            </label>
            <input id="sick-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
            {beside("fromDate")}
          </div>
          <div>
            <label className="eyebrow text-cream/60 block mb-1" htmlFor="sick-to">
              To
            </label>
            {/* No `min`: while a date is typed by hand the field passes through earlier dates ("1" before "17"), and a
                browser that treats those as out of range can leave the last day on its old value. The period is
                checked here, in words, instead. */}
            <input id="sick-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={livePeriod?.field === "toDate" ? true : undefined} className={input} />
            {beside("toDate") ?? (livePeriod?.field === "toDate" && /^\d{4}-\d{2}-\d{2}$/.test(to) ? <p className="text-sm text-coral mt-1">{livePeriod.message}</p> : null)}
          </div>
        </div>

        {record && (
          <div>
            <label className="eyebrow text-cream/60 block mb-1" htmlFor="sick-code">
              Code
            </label>
            {codes.length === 0 ? (
              <p className="text-sm text-amber-400">
                No shift code needs a medical certificate here. A manager ticks &quot;Needs medical certificate&quot; on the Shift codes tab.
              </p>
            ) : (
              <select id="sick-code" value={code?.id ?? ""} onChange={(e) => setChosenCodeId(e.target.value)} className={input}>
                {!code && <option value="">Choose…</option>}
                {codes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            )}
            {beside("shiftCodeId")}
          </div>
        )}

        {mayHandleFiles ? (
          <>
            <div>
              <p className="eyebrow text-cream/60 mb-1">{record ? "Medical certificate (can be added later)" : "Files"}</p>
              <FilePickerButton
                accept={CERTIFICATE_ACCEPT}
                multiple
                disabled={busy}
                label="Choose files"
                tone="quiet"
                selectedText={files.length === 0 ? null : `${files.length} ${files.length === 1 ? "file" : "files"} chosen`}
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  setFiles(picked);
                  const bad = filesProblem(picked);
                  setError(bad ? { field: "files", message: bad } : null);
                }}
              />
              {files.length > 0 && (
                <ul className="text-xs text-cream/50 mt-1 space-y-0.5 break-all">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`}>{f.name}</li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-cream/40 mt-1">PDF, JPG or PNG, up to 5 files of 10 MB each.</p>
              {beside("files")}
            </div>
            <div>
              <label className="eyebrow text-cream/60 block mb-1" htmlFor="sick-note">
                Note (kept with the certificate)
              </label>
              <textarea id="sick-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={input} />
              {beside("note")}
            </div>
          </>
        ) : (
          <p className="text-xs text-cream/40">The certificate is added by the HR director or an administrator.</p>
        )}

        {record && code && (
          <div className="border-t border-cream/10 pt-3 text-sm">
            {!rosterReady ? (
              <p className="text-cream/40">Checking the roster…</p>
            ) : roster.error ? (
              <p className="text-amber-400">
                The days that will change could not be listed ({roster.error}). A shift on any of them would still be replaced.
              </p>
            ) : preview && preview.length > 0 ? (
              <>
                <p className="text-cream/70 mb-1">
                  {changing.length === 0
                    ? `Every day already has ${code.code}: the roster does not change.`
                    : `${changing.length} ${changing.length === 1 ? "day changes" : "days change"} to ${code.code}` +
                      (replacing > 0 ? `, ${replacing} replacing a shift.` : ".")}
                </p>
                {changing.length > 0 && (
                  <ul className="space-y-0.5">
                    {changing.map((d) => (
                      <li key={d.date} className={d.change === "replace" ? "text-amber-400" : "text-cream/60"}>
                        {formatDate(d.date)}:{" "}
                        {d.change === "replace" ? `shift ${d.code} is replaced${d.locked ? " (it is locked)" : ""}` : "free day"}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}
