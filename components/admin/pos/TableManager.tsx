"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ADMIN_API_URL } from "@/lib/backend";
import { createTable, updateTable } from "@/lib/tableClient";
import { ZONE_LABELS } from "@/lib/posOrders";
import DeleteButton from "@/components/admin/DeleteButton";
import type { Table, TableInput, TableShape, Zone } from "@/lib/posTypes";

const SHAPE_LABELS: Record<TableShape, string> = { ROUND: "Round", SQUARE: "Square", RECTANGLE: "Rectangle" };
const SHAPES: TableShape[] = ["ROUND", "SQUARE", "RECTANGLE"];

function TableFields({ values, onChange, zones }: { values: TableInput; onChange: (values: TableInput) => void; zones: Zone[] }) {
  return (
    <div className="grid sm:grid-cols-5 gap-3 items-end">
      <div>
        <label className="eyebrow text-cream/60 block mb-1">Zone</label>
        {zones.length > 1 ? (
          <select aria-label="Zone"
            value={values.zone}
            onChange={(e) => onChange({ ...values, zone: e.target.value as Zone })}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {ZONE_LABELS[z]}
              </option>
            ))}
          </select>
        ) : (
          // A single allowed zone (e.g. the spa tables screen, SPA-only) isn't a real choice -
          // show it as a fixed fact instead of a one-option dropdown.
          <p className="py-2 text-cream text-sm">{ZONE_LABELS[zones[0]]}</p>
        )}
      </div>
      <div>
        <label className="block"><span className="eyebrow text-cream/60 block mb-1">Label</span>
        <input
          type="text"
          required
          minLength={1}
          maxLength={60}
          value={values.label}
          onChange={(e) => onChange({ ...values, label: e.target.value })}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        /></label>
      </div>
      <div>
        <label className="block"><span className="eyebrow text-cream/60 block mb-1">Capacity</span>
        <input
          type="number"
          required
          min={1}
          max={50}
          value={values.capacity}
          onChange={(e) => onChange({ ...values, capacity: Number(e.target.value) })}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        /></label>
      </div>
      <div>
        <label className="block"><span className="eyebrow text-cream/60 block mb-1">Shape</span>
        <select
          value={values.shape ?? "ROUND"}
          onChange={(e) => onChange({ ...values, shape: e.target.value as TableShape })}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral"
        >
          {SHAPES.map((s) => (
            <option key={s} value={s}>
              {SHAPE_LABELS[s]}
            </option>
          ))}
        </select></label>
      </div>
      <label className="flex items-center gap-2 text-sm text-cream/70 pb-2">
        <input
          type="checkbox"
          checked={values.isActive ?? true}
          onChange={(e) => onChange({ ...values, isActive: e.target.checked })}
          className="accent-coral"
        />
        Active
      </label>
    </div>
  );
}

export default function TableManager({
  initialTables,
  canManage,
  zones,
  standalone,
  header,
}: {
  initialTables: Table[];
  canManage: boolean;
  // The zone(s) this instance manages, and the only options its own zone selector offers - the
  // restaurant floor's instance passes every zone except SPA (see AdminPosPage), the spa tables
  // screen's passes only [SPA] (see AdminSpaTablesPage). A single-entry list renders as a fixed
  // fact, not a one-option dropdown - see TableFields.
  zones: Zone[];
  // True on a page whose entire purpose is table management (the spa tables screen) - skips the
  // collapse-behind-a-toggle chrome that makes sense when this sits underneath a live floor view
  // (the restaurant's /admin/pos) but not when it's the page's own primary content.
  standalone?: boolean;
  // Standalone only: the page's own heading, rendered in a row with "New table" on its right -
  // the create button's place on every list page (Treatments' "New treatment", Menu's "New item").
  header?: React.ReactNode;
}) {
  const router = useRouter();
  const emptyForm: TableInput = { zone: zones[0], label: "", capacity: 4, shape: "ROUND", isActive: true };
  // Auto-expanded when the board has nothing to show — this section is the
  // way out of that empty state, not an optional extra behind a click. Always expanded in
  // standalone mode - see this prop's own comment above.
  const [open, setOpen] = useState(standalone || initialTables.length === 0);
  const [tables, setTables] = useState(initialTables);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<TableInput>(emptyForm);
  const [creating, setCreating] = useState(false);
  const [newValues, setNewValues] = useState<TableInput>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit(table: Table) {
    setCreating(false);
    setEditingId(table.id);
    setEditValues({ zone: table.zone, label: table.label, capacity: table.capacity, shape: table.shape, isActive: table.isActive });
    setError(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const result = await createTable(newValues);

    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    setTables((prev) => [...prev, result.data]);
    setNewValues(emptyForm);
    setCreating(false);
    router.refresh();
  }

  // PATCH is a full replace on this API, same as everywhere else — the whole
  // TableInput goes out, not just the field that changed.
  async function handleSaveEdit(id: string) {
    setSubmitting(true);
    setError(null);

    const result = await updateTable(id, editValues);

    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    setTables((prev) => prev.map((t) => (t.id === id ? result.data : t)));
    setEditingId(null);
    router.refresh();
  }

  function handleDeleted(id: string) {
    setTables((prev) => prev.filter((t) => t.id !== id));
    router.refresh();
  }

  const createForm = (
    <form onSubmit={handleCreate} className="bg-ink2/40 border border-cream/10 rounded-xl p-4 space-y-3">
      <p className="eyebrow text-cream/60">New table</p>
      <TableFields values={newValues} onChange={setNewValues} zones={zones} />
      {error && !editingId && <p role="alert" className="text-sm text-coral">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
        >
          {submitting ? "Creating…" : "Create table"}
        </button>
        <button
          type="button"
          onClick={() => {
            setCreating(false);
            setNewValues(emptyForm);
            setError(null);
          }}
          className="text-sm text-cream/50 hover:text-cream transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );

  const newTableButton = (
    <button
      type="button"
      onClick={() => {
        setError(null);
        setEditingId(null);
        setCreating(true);
      }}
      disabled={creating}
      className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-60"
    >
      New table
    </button>
  );

  return (
    <div id="table-manager" className={standalone ? undefined : "mt-8 pt-8 border-t border-cream/10"}>
      {standalone && (
        <div className="flex items-center justify-between gap-4 mb-8">
          {header}
          {canManage && newTableButton}
        </div>
      )}
      {!standalone && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-sm text-cream/60 hover:text-cream transition-colors"
        >
          {open ? "Hide table management" : "Manage tables"}
        </button>
      )}

      {open && (
        <div className={standalone ? "space-y-4 max-w-4xl" : "mt-4 space-y-4 max-w-4xl"}>
          {/* Standalone: the form opens right under the header button that opened it. */}
          {canManage && standalone && creating && createForm}
          {tables.length === 0 && (
            <p className="text-cream/50 text-sm">
              {canManage ? "No tables set up yet — add one below." : "No tables set up yet. Ask a manager to add some."}
            </p>
          )}

          <div className="space-y-2">
            {tables.map((table) =>
              editingId === table.id ? (
                <div key={table.id} className="bg-ink2/40 border border-cream/10 rounded-xl p-4 space-y-3">
                  <TableFields values={editValues} onChange={setEditValues} zones={zones} />
                  {error && <p role="alert" className="text-sm text-coral">{error}</p>}
                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSaveEdit(table.id)}
                      className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
                    >
                      {submitting ? "Saving…" : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setError(null);
                      }}
                      className="text-sm text-cream/50 hover:text-cream transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div key={table.id} className="flex items-center gap-4 bg-ink2/40 border border-cream/10 rounded-xl p-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-lg">
                      {table.label} <span className="text-cream/40 text-sm">· {ZONE_LABELS[table.zone]}</span>
                    </p>
                    <p className="text-sm text-cream/60">
                      {/* A spa table takes one guest: its seats say nothing. */}
                      {table.zone !== "SPA" && `Seats ${table.capacity} · `}
                      {SHAPE_LABELS[table.shape]}
                      {!table.isActive && " · Inactive"}
                    </p>
                  </div>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(table)}
                        className="text-sm text-sea hover:text-coral transition-colors"
                      >
                        Edit
                      </button>
                      <DeleteButton
                        url={`${ADMIN_API_URL}/tables/${table.id}`}
                        confirmText={`Delete "${table.label}"? This can't be undone.`}
                        onDeleted={() => handleDeleted(table.id)}
                      />
                    </>
                  )}
                </div>
              )
            )}
          </div>

          {canManage && !standalone && (creating ? createForm : newTableButton)}
        </div>
      )}
    </div>
  );
}
