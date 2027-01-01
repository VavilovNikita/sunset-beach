"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import FilePickerButton from "@/components/FilePickerButton";
import {
  addMedicalCertificateFiles,
  deleteMedicalCertificate,
  deleteMedicalCertificateFile,
  downloadMedicalCertificateFile,
  updateMedicalCertificate,
} from "@/lib/medicalCertificateClient";
import {
  CERTIFICATE_ACCEPT,
  fileCountLabel,
  fileSizeLabel,
  filesProblem,
  medicalFormError,
  noteProblem,
  periodProblem,
  type MedicalFormError,
} from "@/lib/medicalLeave";
import { closeOnBackdrop } from "@/lib/backdrop";
import { formatDate, formatTimestamp } from "@/lib/formatDate";
import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import type { MedicalCertificate, MedicalCertificateFile } from "@/lib/types";

// One certificate. A manager sees that it exists - whose, which dates, who uploaded it, how many files - and
// nothing it holds: the server sends the note and the files to the HR director and administrators only. Opening,
// adding and editing are theirs; deleting is an administrator's (the server enforces all of it). Used from the
// roster grid's paperclip and from the Medical certificates tab.
export default function CertificatePanel({
  certificate: initial,
  mayHandleFiles,
  mayDelete,
  onClose,
}: {
  certificate: MedicalCertificate;
  mayHandleFiles: boolean;
  mayDelete: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [certificate, setCertificate] = useState(initial);
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<{ fileId: string; message: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ from: string; to: string; note: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<MedicalFormError | null>(null);
  const [deleting, setDeleting] = useState<{ kind: "certificate" } | { kind: "file"; file: MedicalCertificateFile } | null>(null);

  useCloseOnBrowserBack(true, onClose);

  function changed(updated: MedicalCertificate) {
    setCertificate(updated);
    router.refresh();
  }

  async function open(file: MedicalCertificateFile) {
    setOpening(file.id);
    setOpenError(null);
    const failure = await downloadMedicalCertificateFile(certificate.id, file.id, file.originalName);
    setOpening(null);
    if (failure) setOpenError({ fileId: file.id, message: failure });
  }

  async function add(picked: File[]) {
    if (picked.length === 0) return;
    const bad = filesProblem(picked);
    setAddError(bad);
    if (bad) return;
    setAdding(true);
    const result = await addMedicalCertificateFiles(certificate.id, picked);
    setAdding(false);
    if (!result.ok) {
      setAddError(result.error);
      return;
    }
    changed(result.data);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const period = periodProblem(edit.from, edit.to);
    const badNote = noteProblem(edit.note);
    const problem: MedicalFormError | null = period ?? (badNote ? { field: "note", message: badNote } : null);
    setEditError(problem);
    if (problem) return;
    setSaving(true);
    const result = await updateMedicalCertificate(certificate.id, {
      fromDate: edit.from,
      toDate: edit.to,
      note: edit.note.trim() || null,
    });
    setSaving(false);
    if (!result.ok) {
      setEditError(medicalFormError(result.error, result.body));
      return;
    }
    setEdit(null);
    changed(result.data);
  }

  const period =
    certificate.fromDate === certificate.toDate
      ? formatDate(certificate.fromDate)
      : `${formatDate(certificate.fromDate)} – ${formatDate(certificate.toDate)}`;
  const input = "w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral";
  const link = "text-sm text-sea hover:text-coral transition-colors disabled:opacity-50";

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60 p-4" {...closeOnBackdrop(onClose)}>
        <div
          role="dialog" aria-busy={saving}
          aria-modal="true"
          className="bg-ink2 border border-cream/10 rounded-xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto text-left"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="eyebrow text-sea mb-1">Medical certificate · {period}</p>
          <h2 className="font-display italic text-2xl mb-2">{certificate.employeeName}</h2>
          <p className="text-xs text-cream/40 mb-3">
            Uploaded by {certificate.uploadedByName}, {formatTimestamp(certificate.createdAt)}
          </p>
          {certificate.note && <p className="text-sm text-cream/70 mb-3 whitespace-pre-wrap break-words">Note: {certificate.note}</p>}

          {!certificate.files && <p className="text-sm text-cream/70 mb-3">{fileCountLabel(certificate.fileCount)}</p>}
          <ul className="space-y-2 mb-3">
            {certificate.files?.map((file) => (
              <li key={file.id} className="border border-cream/10 rounded-lg px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-cream break-all">{file.originalName}</p>
                    <p className="text-xs text-cream/40">
                      {fileSizeLabel(file.sizeBytes)} · {formatTimestamp(file.uploadedAt)}
                    </p>
                  </div>
                  {mayHandleFiles && (
                    <button type="button" onClick={() => open(file)} disabled={opening === file.id} className={link}>
                      {opening === file.id ? "Opening…" : "Open"}
                    </button>
                  )}
                  {mayDelete && certificate.fileCount > 1 && (
                    <button
                      type="button"
                      onClick={() => setDeleting({ kind: "file", file })}
                      className="text-sm text-coral/80 hover:text-coral transition-colors"
                    >
                      Delete
                    </button>
                  )}
                </div>
                {openError?.fileId === file.id && <p className="text-sm text-coral mt-1">{openError.message}</p>}
              </li>
            ))}
          </ul>
          {!mayHandleFiles && <p className="text-sm text-cream/50 mb-3">Only the HR director and administrators can open certificates.</p>}

          {mayHandleFiles && !edit && (
            <div className="flex flex-wrap items-center gap-4 mb-3">
              <FilePickerButton
                accept={CERTIFICATE_ACCEPT}
                multiple
                disabled={adding}
                label={adding ? "Uploading…" : "Add files"}
                tone="quiet"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  // Cleared so that choosing the same file again after a refusal is a change.
                  e.target.value = "";
                  void add(picked);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setEditError(null);
                  setEdit({ from: certificate.fromDate, to: certificate.toDate, note: certificate.note ?? "" });
                }}
                className={link}
              >
                Edit dates and note
              </button>
            </div>
          )}
          {addError && <p className="text-sm text-coral mb-3">{addError}</p>}

          {edit && (
            <form onSubmit={save} className="space-y-3 mb-3 border-t border-cream/10 pt-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="eyebrow text-cream/60 block mb-1">From</span>
                  <input type="date" value={edit.from} onChange={(e) => setEdit({ ...edit, from: e.target.value })} className={input} />
                </label>
                <label className="block">
                  <span className="eyebrow text-cream/60 block mb-1">To</span>
                  <input type="date" value={edit.to} onChange={(e) => setEdit({ ...edit, to: e.target.value })} className={input} />
                </label>
              </div>
              <label className="block">
                <span className="eyebrow text-cream/60 block mb-1">Note</span>
                <textarea value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} rows={2} className={input} />
              </label>
              <p className="text-xs text-cream/40">Changing the dates here changes no day in the roster.</p>
              {editError && <p className="text-sm text-coral">{editError.message}</p>}
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
                <button type="button" onClick={() => setEdit(null)} disabled={saving} className="text-sm text-cream/50 hover:text-cream">
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="flex items-center gap-4 border-t border-cream/10 pt-3">
            {mayDelete && (
              <button
                type="button"
                onClick={() => setDeleting({ kind: "certificate" })}
                className="rounded-full bg-coral/20 hover:bg-coral/30 text-coral transition-colors px-4 py-2 text-sm"
              >
                Delete certificate
              </button>
            )}
            <button type="button" onClick={onClose} className="text-sm text-cream/50 hover:text-cream transition-colors ml-auto">
              Close
            </button>
          </div>
        </div>
      </div>

      {deleting?.kind === "certificate" && (
        <ConfirmActionDialog
          eyebrow="Delete certificate"
          title={`Delete the medical certificate of ${certificate.employeeName} (${period})?`}
          confirmLabel="Delete certificate"
          busyLabel="Deleting…"
          action={async () => {
            const result = await deleteMedicalCertificate(certificate.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setDeleting(null);
            router.refresh();
            onClose();
          }}
          onBack={() => setDeleting(null)}
        >
          <p className="text-sm text-cream/60">The files are removed for good. The roster is not changed; History keeps that it existed.</p>
        </ConfirmActionDialog>
      )}
      {deleting?.kind === "file" && (
        <ConfirmActionDialog
          eyebrow="Delete file"
          title={`Delete ${deleting.file.originalName}?`}
          confirmLabel="Delete file"
          busyLabel="Deleting…"
          action={async () => {
            const result = await deleteMedicalCertificateFile(certificate.id, deleting.file.id);
            if (!result.ok) return result.error;
            changed(result.data);
            return null;
          }}
          onDone={() => setDeleting(null)}
          onBack={() => setDeleting(null)}
        >
          <p className="text-sm text-cream/60">The file is removed for good.</p>
        </ConfirmActionDialog>
      )}
    </>
  );
}
