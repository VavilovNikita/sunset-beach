"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import {
  createShiftCode,
  createShiftCodeVersion,
  updateShiftCodeActive,
  updateShiftCodeDisplayColor,
  updateShiftCodeKind,
  updateShiftCodeRequiresCertificate,
} from "@/lib/rosterClient";
import { describeShiftHours, endsNextDay, STAFF_AREA_LABELS } from "@/lib/rosterGrid";
import type { ShiftCode, ShiftCodeCreateInput, ShiftCodeKind, ShiftCodeVersionInput, StaffArea } from "@/lib/types";
import { formatDate } from "@/lib/formatDate";
import { hotelDateKey } from "@/lib/hotelDate";

// Neutral starting point for the picker on a code with no displayColor and no suggestedColor -
// never saved on its own; the admin still has to press Save. Matches this screen's own ink2 tone.
const NEUTRAL_COLOR_DEFAULT = "#153138";

const STAFF_AREAS: StaffArea[] = ["ADMIN", "FRONT_OFFICE", "MAINTENANCE", "HOUSEKEEPING", "RESTAURANT", "KITCHEN"];
const SHARED_LABEL = "Shared (every area)";

const SHIFT_CODE_KINDS: ShiftCodeKind[] = ["MORNING", "SPLIT", "EVENING", "OPEN_SCHEDULE", "ABSENCE"];
const SHIFT_CODE_KIND_LABELS: Record<ShiftCodeKind, string> = {
  MORNING: "Morning",
  SPLIT: "Split",
  EVENING: "Evening",
  OPEN_SCHEDULE: "Open schedule",
  ABSENCE: "Absence",
};

// Local-only form shape: kind starts unset ("") so nothing is silently defaulted - a person
// chooses it, or the Save button stays disabled (see the required attribute below).
type FormState = Omit<ShiftCodeCreateInput, "kind"> & { kind: ShiftCodeKind | "" };

function emptyForm(): FormState {
  return {
    staffArea: null,
    code: "",
    kind: "",
    startTime1: "",
    endTime1: "",
    startTime2: "",
    endTime2: "",
    countsAsWorked: true,
    isPaid: true,
    effectiveFrom: hotelDateKey(new Date()),
  };
}

// Under an end time that is before its start: a night shift, said before it is saved.
function NextDayHint({ start, end }: { start: string | null | undefined; end: string | null | undefined }) {
  return <p className="text-xs text-cream/60 mt-1 min-h-4">{endsNextDay(start, end) ? "ends the next day" : ""}</p>;
}

// The one row-level action here that mutates an existing ShiftCode in place instead of creating a
// new version - see ShiftCode.kind's own comment. Pre-filled with the backend's own suggestion
// (computed from the code's shape), editable before confirming.
function KindConfirmRow({ code, onConfirmed }: { code: ShiftCode; onConfirmed: (updated: ShiftCode) => void }) {
  const [selected, setSelected] = useState<ShiftCodeKind>(code.suggestedKind ?? "MORNING");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setSaving(true);
    setError(null);
    const result = await updateShiftCodeKind(code.id, selected);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onConfirmed(result.data);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 mt-1">
      <span className="text-xs text-amber-400">Kind not set{code.suggestedKind ? " - suggested:" : ""}</span>
      <select
        aria-label={`Kind of ${code.code}`}
        value={selected}
        onChange={(e) => setSelected(e.target.value as ShiftCodeKind)}
        className="bg-ink2 border border-cream/20 rounded-lg px-3 py-0.5 text-cream text-xs focus:outline-none focus:border-coral"
      >
        {SHIFT_CODE_KINDS.map((k) => (
          <option key={k} value={k}>
            {SHIFT_CODE_KIND_LABELS[k]}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={handleConfirm}
        disabled={saving}
        className="text-xs text-sea hover:text-coral transition-colors disabled:opacity-50"
      >
        {saving ? "…" : "Confirm"}
      </button>
      {error && <span className="text-xs text-coral">{error}</span>}
    </div>
  );
}

// The second field mutated in place on an existing ShiftCode row - see ShiftCode.displayColor's
// own comment. Always rendered (unlike KindConfirmRow, which only shows once kind is unset):
// there's no "unconfirmed" state to protect here, a colour is either picked or it isn't, and an
// admin may want to change or clear one that's already set. Prefilled with suggestedColor only
// for "9"/"9S" - every other code starts from a plain neutral swatch nobody is nudged toward.
function DisplayColorRow({ code, onSaved }: { code: ShiftCode; onSaved: (updated: ShiftCode) => void }) {
  const [color, setColor] = useState(code.displayColor ?? code.suggestedColor ?? NEUTRAL_COLOR_DEFAULT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = color !== (code.displayColor ?? code.suggestedColor ?? NEUTRAL_COLOR_DEFAULT);

  async function handleSave() {
    setSaving(true);
    setError(null);
    const result = await updateShiftCodeDisplayColor(code.id, { displayColor: color });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  async function handleClear() {
    setSaving(true);
    setError(null);
    const result = await updateShiftCodeDisplayColor(code.id, { displayColor: null });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setColor(NEUTRAL_COLOR_DEFAULT);
    onSaved(result.data);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 mt-1">
      <span className="text-xs text-cream/40">Colour{!code.displayColor && code.suggestedColor ? " - suggested:" : ""}</span>
      <input
        type="color"
        value={color}
        onChange={(e) => setColor(e.target.value)}
        className="h-6 w-8 rounded border border-cream/20 bg-transparent p-0 cursor-pointer"
        aria-label={`Colour for code ${code.code}`}
      />
      <span className="text-xs text-cream/40 tabular-nums">{color}</span>
      {dirty && (
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="text-xs text-sea hover:text-coral transition-colors disabled:opacity-50"
        >
          {saving ? "…" : "Save"}
        </button>
      )}
      {code.displayColor && (
        <button
          type="button"
          onClick={handleClear}
          disabled={saving}
          className="text-xs text-cream/40 hover:text-coral transition-colors disabled:opacity-50"
        >
          Clear
        </button>
      )}
      {error && <span className="text-xs text-coral">{error}</span>}
    </div>
  );
}

// The third field mutated in place (ShiftCode.requiresCertificate): whether a day with this code is sick
// leave a medical certificate is expected for. Shown for absence codes only - the server refuses any other.
function CertificateRow({ code, onSaved }: { code: ShiftCode; onSaved: (updated: ShiftCode) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(checked: boolean) {
    setSaving(true);
    setError(null);
    const result = await updateShiftCodeRequiresCertificate(code.id, checked);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  return (
    <div className="flex flex-wrap items-center gap-2 mt-1">
      <label className="flex items-center gap-2 text-xs text-cream/60">
        <input
          type="checkbox"
          checked={code.requiresCertificate}
          disabled={saving}
          onChange={(e) => handleChange(e.target.checked)}
          className="accent-coral"
        />
        Needs medical certificate
      </label>
      {error && <span className="text-xs text-coral">{error}</span>}
    </div>
  );
}

// Edits an existing code's terms - the code text and area stay. Saved as a new version from the
// chosen date (today by default), never an in-place change (see createShiftCodeVersion): entries
// from that date on follow the new terms, earlier days keep the old ones.
function EditVersionForm({
  code,
  mayChangeCertificate,
  onSaved,
  onCancel,
}: {
  code: ShiftCode;
  mayChangeCertificate: boolean;
  onSaved: (updated: ShiftCode) => void;
  onCancel: () => void;
}) {
  const todayKey = hotelDateKey(new Date());
  const [form, setForm] = useState({
    effectiveFrom: todayKey,
    kind: (code.kind ?? code.suggestedKind ?? "") as ShiftCodeKind | "",
    startTime1: code.startTime1 ?? "",
    endTime1: code.endTime1 ?? "",
    startTime2: code.startTime2 ?? "",
    endTime2: code.endTime2 ?? "",
    countsAsWorked: code.countsAsWorked,
    isPaid: code.isPaid,
    hasColor: code.displayColor != null,
    displayColor: code.displayColor ?? NEUTRAL_COLOR_DEFAULT,
    requiresCertificate: code.requiresCertificate,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (form.startTime2 && !form.startTime1) {
      setError("Fill in Start 1 and End 1 before Start 2 and End 2.");
      return;
    }
    if (!form.kind) {
      setError("Choose what kind of shift this is.");
      return;
    }
    if (!form.effectiveFrom) {
      setError("Choose the date these terms start.");
      return;
    }
    setSaving(true);
    setError(null);
    const input: ShiftCodeVersionInput = {
      effectiveFrom: form.effectiveFrom,
      kind: form.kind,
      startTime1: form.startTime1 || null,
      endTime1: form.endTime1 || null,
      startTime2: form.startTime2 || null,
      endTime2: form.endTime2 || null,
      countsAsWorked: form.countsAsWorked,
      isPaid: form.isPaid,
      displayColor: form.hasColor ? form.displayColor : null,
      // Absence codes only; any other kind drops it on the server.
      requiresCertificate: mayChangeCertificate && form.kind === "ABSENCE" ? form.requiresCertificate : undefined,
    };
    const result = await createShiftCodeVersion(code.id, input);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }

  const timeInput = (key: "startTime1" | "endTime1" | "startTime2" | "endTime2", label: string) => (
    <div>
      <label className="block"><span className="eyebrow text-cream/60 block mb-1">{label}</span>
      <input
        type="time"
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
      /></label>
      <NextDayHint
        start={key === "endTime1" ? form.startTime1 : key === "endTime2" ? form.startTime2 : ""}
        end={key === "endTime1" ? form.endTime1 : key === "endTime2" ? form.endTime2 : ""}
      />
    </div>
  );

  return (
    <form onSubmit={handleSave} className="space-y-3 mt-2">
      <p className="text-xs text-cream/40">
        Saved as a new version. Days from the effective date on (including ones already planned) use the new terms; earlier days keep the old
        ones.
      </p>
      <div className="grid sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">Effective from</span>
          <input
            type="date"
            required
            value={form.effectiveFrom}
            onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
          /></label>
        </div>
        <div>
          <label className="block"><span className="eyebrow text-cream/60 block mb-1">Kind</span>
          <select
            required
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value as ShiftCodeKind })}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
          >
            <option value="">Which kind is this?</option>
            {SHIFT_CODE_KINDS.map((k) => (
              <option key={k} value={k}>
                {SHIFT_CODE_KIND_LABELS[k]}
              </option>
            ))}
          </select></label>
        </div>
      </div>
      <div className="grid sm:grid-cols-4 gap-3 items-end">
        {timeInput("startTime1", "Start 1")}
        {timeInput("endTime1", "End 1")}
        {timeInput("startTime2", "Start 2 (split shift)")}
        {timeInput("endTime2", "End 2")}
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-2 text-sm text-cream/70">
          <input
            type="checkbox"
            checked={form.countsAsWorked}
            onChange={(e) => setForm({ ...form, countsAsWorked: e.target.checked })}
            className="accent-coral"
          />
          Counts as worked
        </label>
        <label className="flex items-center gap-2 text-sm text-cream/70">
          <input type="checkbox" checked={form.isPaid} onChange={(e) => setForm({ ...form, isPaid: e.target.checked })} className="accent-coral" />
          Paid
        </label>
        <label className="flex items-center gap-2 text-sm text-cream/70">
          <input type="checkbox" checked={form.hasColor} onChange={(e) => setForm({ ...form, hasColor: e.target.checked })} className="accent-coral" />
          Colour
        </label>
        {form.hasColor && (
          <input
            type="color"
            value={form.displayColor}
            onChange={(e) => setForm({ ...form, displayColor: e.target.value })}
            className="h-6 w-8 rounded border border-cream/20 bg-transparent p-0 cursor-pointer"
            aria-label={`Colour for code ${code.code}`}
          />
        )}
        {mayChangeCertificate && form.kind === "ABSENCE" && (
          <label className="flex items-center gap-2 text-sm text-cream/70">
            <input
              type="checkbox"
              checked={form.requiresCertificate}
              onChange={(e) => setForm({ ...form, requiresCertificate: e.target.checked })}
              className="accent-coral"
            />
            Needs medical certificate
          </label>
        )}
      </div>
      {form.effectiveFrom && form.effectiveFrom < todayKey && (
        <p className="text-xs text-amber-400">
          This date is in the past: days from {formatDate(form.effectiveFrom)} up to today will be recalculated with the new terms (coverage,
          hours, attendance reports).
        </p>
      )}
      {form.effectiveFrom && form.effectiveFrom < code.effectiveFrom && (
        <p className="text-xs text-coral">
          This code&apos;s current version starts on {formatDate(code.effectiveFrom)} - an earlier date will be refused.
        </p>
      )}
      {form.kind === "ABSENCE" && form.countsAsWorked && (
        <p className="text-xs text-amber-400">An absence can&apos;t count as worked - pick another kind (e.g. Open schedule) or untick Counts as worked.</p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save new version"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-cream/50 hover:text-cream transition-colors">
          Cancel
        </button>
      </div>
      {error && <p className="text-sm text-coral">{error}</p>}
    </form>
  );
}

// Codes are versioned, never changed in place (see ShiftCode's own description). "New shift code" creates a code
// that does not exist yet (409 otherwise); "Edit" on a row saves a new version of it effective today
// (EditVersionForm). "Retire" takes a code out of the pickers, "Bring back" (under Retired) returns it; days that
// already have it keep it. `initialCodes` carries the retired ones too (GET /shift-codes?includeRetired=true).
// `mayChangeCertificate`: whether a code needs a medical certificate is the administrators'
// to set. For anyone else the box is not shown and nothing is sent, so a new version keeps the code's own.
export default function ShiftCodeManager({ initialCodes, mayChangeCertificate }: { initialCodes: ShiftCode[]; mayChangeCertificate: boolean }) {
  const router = useRouter();
  const [codes, setCodes] = useState(initialCodes);
  const [filterArea, setFilterArea] = useState<StaffArea | "">("");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [retiring, setRetiring] = useState<ShiftCode | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<{ id: string; text: string } | null>(null);

  const inArea = filterArea ? codes.filter((c) => c.staffArea === filterArea) : codes;
  const visible = inArea.filter((c) => c.active);
  const retired = inArea.filter((c) => !c.active).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
  // This list is the raw, unresolved "every code as stored" view (see GET /shift-codes's own
  // description) - a shared and an area-scoped row for the same code both show up here, each in
  // its own group, which is the point: this screen is for seeing the collision, not resolving it
  // the way the roster grid's per-employee picker does.
  const grouped = [
    { area: null as StaffArea | null, codes: visible.filter((c) => c.staffArea === null) },
    ...STAFF_AREAS.map((area) => ({ area: area as StaffArea | null, codes: visible.filter((c) => c.staffArea === area) })),
  ].filter((g) => g.codes.length > 0);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (form.startTime2 && !form.startTime1) {
      setError("Fill in Start 1 and End 1 before Start 2 and End 2.");
      return;
    }
    if (!form.kind) {
      setError("Choose what kind of shift this is.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const input: ShiftCodeCreateInput = {
      ...form,
      kind: form.kind,
      requiresCertificate: mayChangeCertificate && form.kind === "ABSENCE" ? form.requiresCertificate : undefined,
      startTime1: form.startTime1 || null,
      endTime1: form.endTime1 || null,
      startTime2: form.startTime2 || null,
      endTime2: form.endTime2 || null,
    };
    const result = await createShiftCode(input);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCodes((prev) => [...prev, result.data]);
    setForm(emptyForm());
    setCreating(false);
    router.refresh();
  }

  // Replaces the row in place - kind is mutated on the existing row, not versioned into a new
  // one (see ShiftCode.kind's own comment), so this is the one update here that never touches
  // which rows exist, only one row's own field.
  function handleKindConfirmed(updated: ShiftCode) {
    setCodes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    router.refresh();
  }

  // The edited row is retired and the returned version replaces it (a different id, except for a
  // second edit the same day, which amends today's version).
  function handleVersionSaved(editedId: string, updated: ShiftCode) {
    setCodes((prev) => [...prev.filter((c) => c.id !== editedId && c.id !== updated.id), updated]);
    setEditingId(null);
    router.refresh();
  }

  // Same in-place row replacement as handleKindConfirmed - displayColor and requiresCertificate are also
  // mutated on an existing row rather than versioned (see ShiftCode.displayColor's own comment).
  function handleDisplayColorSaved(updated: ShiftCode) {
    setCodes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    router.refresh();
  }

  function handleActiveChanged(updated: ShiftCode) {
    setCodes((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    router.refresh();
  }

  async function handleRestore(code: ShiftCode) {
    setRestoring(code.id);
    setRestoreError(null);
    const result = await updateShiftCodeActive(code.id, true);
    setRestoring(null);
    if (!result.ok) {
      setRestoreError({ id: code.id, text: result.error });
      return;
    }
    handleActiveChanged(result.data);
  }

  // A code that needs a medical certificate is the administrators' to take out of use (the server's rule).
  const mayRetire = (c: ShiftCode) => mayChangeCertificate || !c.requiresCertificate;

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-4">
        <select
          aria-label="Area"
          value={filterArea}
          onChange={(e) => setFilterArea(e.target.value as StaffArea | "")}
          className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        >
          <option value="">All areas</option>
          {STAFF_AREAS.map((a) => (
            <option key={a} value={a}>
              {STAFF_AREA_LABELS[a]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium"
        >
          New shift code
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className="bg-ink2/40 border border-cream/10 rounded-xl p-4 space-y-3 mb-4">
          <p className="eyebrow text-cream/60">New shift code</p>
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Area</span>
              <select
                value={form.staffArea ?? ""}
                onChange={(e) => setForm({ ...form, staffArea: e.target.value ? (e.target.value as StaffArea) : null })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              >
                <option value="">{SHARED_LABEL}</option>
                {STAFF_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {STAFF_AREA_LABELS[a]}
                  </option>
                ))}
              </select></label>
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Code</span>
              <input
                type="text"
                required
                maxLength={12}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="9, OP, PH…"
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm placeholder:text-cream/40 focus:outline-none focus:border-coral"
              /></label>
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Effective from</span>
              <input
                type="date"
                required
                value={form.effectiveFrom}
                onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              /></label>
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Kind</span>
              <select
                required
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as ShiftCodeKind })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              >
                <option value="">Which kind is this?</option>
                {SHIFT_CODE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {SHIFT_CODE_KIND_LABELS[k]}
                  </option>
                ))}
              </select></label>
            </div>
          </div>
          <p className="text-xs text-cream/40">Leave every time blank for an absence or for OP (worked, no fixed hours). An end before its start is on the next day: 22:00 to 06:00 is a night shift.</p>
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Start 1</span>
              <input
                type="time"
                value={form.startTime1 ?? ""}
                onChange={(e) => setForm({ ...form, startTime1: e.target.value })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              /></label>
              <NextDayHint start="" end="" />
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">End 1</span>
              <input
                type="time"
                value={form.endTime1 ?? ""}
                onChange={(e) => setForm({ ...form, endTime1: e.target.value })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              /></label>
              <NextDayHint start={form.startTime1} end={form.endTime1} />
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Start 2 (split shift)</span>
              <input
                type="time"
                value={form.startTime2 ?? ""}
                onChange={(e) => setForm({ ...form, startTime2: e.target.value })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              /></label>
              <NextDayHint start="" end="" />
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">End 2</span>
              <input
                type="time"
                value={form.endTime2 ?? ""}
                onChange={(e) => setForm({ ...form, endTime2: e.target.value })}
                className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
              /></label>
              <NextDayHint start={form.startTime2} end={form.endTime2} />
            </div>
          </div>
          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm text-cream/70">
              <input
                type="checkbox"
                checked={form.countsAsWorked}
                onChange={(e) => setForm({ ...form, countsAsWorked: e.target.checked })}
                className="accent-coral"
              />
              Counts as worked
            </label>
            <label className="flex items-center gap-2 text-sm text-cream/70">
              <input type="checkbox" checked={form.isPaid} onChange={(e) => setForm({ ...form, isPaid: e.target.checked })} className="accent-coral" />
              Paid
            </label>
            {mayChangeCertificate && form.kind === "ABSENCE" && (
              <label className="flex items-center gap-2 text-sm text-cream/70">
                <input
                  type="checkbox"
                  checked={form.requiresCertificate ?? false}
                  onChange={(e) => setForm({ ...form, requiresCertificate: e.target.checked })}
                  className="accent-coral"
                />
                Needs medical certificate
              </label>
            )}
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
            >
              {submitting ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setForm(emptyForm());
                setError(null);
              }}
              className="text-sm text-cream/50 hover:text-cream transition-colors"
            >
              Cancel
            </button>
          </div>
          {error && <p className="text-sm text-coral">{error}</p>}
        </form>
      )}

      {grouped.length === 0 && <p className="text-cream/50 text-sm">No shift codes yet.</p>}

      <div className="space-y-6">
        {grouped.map(({ area, codes: areaCodes }) => (
          <div key={area ?? "shared"}>
            <p className="eyebrow text-cream/40 mb-2">{area ? STAFF_AREA_LABELS[area] : SHARED_LABEL}</p>
            <div className="space-y-2">
              {areaCodes.map((c) => (
                <div key={c.id} className="flex items-center gap-4 bg-ink2/40 border border-cream/10 rounded-xl p-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-lg">
                      {c.code}
                    </p>
                    <p className="text-sm text-cream/60">
                      {describeShiftHours(c)}
                      {" · "}
                      {c.countsAsWorked ? "Counts as worked" : "Does not count as worked"}
                      {" · "}
                      {c.isPaid ? "Paid" : "Unpaid"}
                      {c.kind && (
                        <>
                          {" · "}
                          {SHIFT_CODE_KIND_LABELS[c.kind]}
                        </>
                      )}
                    </p>
                    {editingId === c.id ? (
                      <EditVersionForm code={c} mayChangeCertificate={mayChangeCertificate} onSaved={(updated) => handleVersionSaved(c.id, updated)} onCancel={() => setEditingId(null)} />
                    ) : (
                      <>
                        {!c.kind && <KindConfirmRow code={c} onConfirmed={handleKindConfirmed} />}
                        <DisplayColorRow code={c} onSaved={handleDisplayColorSaved} />
                        {mayChangeCertificate && c.active && c.kind === "ABSENCE" && <CertificateRow code={c} onSaved={handleDisplayColorSaved} />}
                      </>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 self-start">
                    <p className="text-xs text-cream/40">from {formatDate(c.effectiveFrom)}</p>
                    {editingId !== c.id && (
                      <button type="button" onClick={() => setEditingId(c.id)} className="text-xs text-sea hover:text-coral transition-colors">
                        Edit
                      </button>
                    )}
                    {editingId !== c.id && mayRetire(c) && (
                      <button type="button" onClick={() => setRetiring(c)} className="text-xs text-cream/50 hover:text-coral transition-colors">
                        Retire
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {retired.length > 0 && (
        <div className="mt-8">
          <p className="eyebrow text-cream/40 mb-2">Retired</p>
          <p className="text-xs text-cream/40 mb-2">Not offered for new shifts. Days that already have one of these codes keep it.</p>
          <div className="space-y-2">
            {retired.map((c) => (
              <div key={c.id} className="flex items-center gap-4 bg-ink2/20 border border-cream/10 rounded-xl p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-cream/60">
                    <span className="font-display text-lg">{c.code}</span> · {describeShiftHours(c)} · {c.staffArea ? STAFF_AREA_LABELS[c.staffArea] : SHARED_LABEL}
                  </p>
                  {restoreError?.id === c.id && <p role="alert" className="text-xs text-coral mt-1">{restoreError.text}</p>}
                </div>
                {mayRetire(c) && (
                  <button
                    type="button"
                    onClick={() => handleRestore(c)}
                    disabled={restoring === c.id}
                    className="text-xs text-sea hover:text-coral transition-colors disabled:opacity-50"
                  >
                    {restoring === c.id ? "Bringing back…" : "Bring back"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {retiring && (
        <ConfirmActionDialog
          eyebrow="Retire a code"
          title={`Retire ${retiring.code} (${describeShiftHours(retiring)})?`}
          confirmLabel="Retire"
          busyLabel="Retiring…"
          action={async () => {
            const result = await updateShiftCodeActive(retiring.id, false);
            if (!result.ok) return result.error;
            handleActiveChanged(result.data);
            return null;
          }}
          onDone={() => setRetiring(null)}
          onBack={() => setRetiring(null)}
        >
          <p className="text-sm text-cream/60">
            It is no longer offered for new shifts. Days that already have it, past and planned, keep it. You can bring it back at any time.
          </p>
        </ConfirmActionDialog>
      )}
    </div>
  );
}
