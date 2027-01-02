"use client";

import { useState } from "react";
import UnsavedEditsGuard from "@/components/admin/UnsavedEditsGuard";
import { useRouter } from "next/navigation";
import { adminJsonInit, adminRequest } from "@/lib/adminFetch";
import type { Room } from "@/lib/types";

type RoomFormValues = {
  name: string;
  description: string;
  capacity: number;
  basePrice: number;
};

export default function RoomForm({
  mode,
  roomId,
  initialValues,
  activeUnitCount,
}: {
  mode: "create" | "edit";
  roomId?: string;
  initialValues?: RoomFormValues;
  // Read-only — how many physical rooms currently exist under this type.
  // Only present in edit mode; a brand-new type has no rooms yet, and
  // they're added afterward via the room manager below this form.
  activeUnitCount?: number;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Omit<RoomFormValues, "basePrice"> & { basePrice: number | "" }>(
    initialValues ?? { name: "", description: "", capacity: 2, basePrice: "" }
  );
  const [opened] = useState(values);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const result = await adminRequest<Room>(
      mode === "create" ? "/rooms" : `/rooms/${roomId}`,
      adminJsonInit(mode === "create" ? "POST" : "PATCH", values),
      "Something went wrong."
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    if (mode === "create") {
      router.push(`/admin/rooms/${result.data.id}/edit`);
    } else {
      router.push("/admin/rooms");
    }
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-xl">
      <UnsavedEditsGuard dirty={JSON.stringify(values) !== JSON.stringify(opened)} />
      <div>
        <label htmlFor="room-form-name" className="eyebrow text-cream/60 block mb-1">Name</label>
        <input
          id="room-form-name"
          type="text"
          required
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
        />
      </div>

      <div>
        <label htmlFor="room-form-description" className="eyebrow text-cream/60 block mb-1">Description</label>
        <textarea
          id="room-form-description"
          required
          rows={4}
          value={values.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="room-form-capacity" className="eyebrow text-cream/60 block mb-1">Capacity (guests per room)</label>
          <input
            id="room-form-capacity"
            type="number"
            min={1}
            max={20}
            required
            value={values.capacity}
            onChange={(e) => setValues((v) => ({ ...v, capacity: Number(e.target.value) }))}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
          />
        </div>
        <div>
          <label htmlFor="room-form-base-price-night" className="eyebrow text-cream/60 block mb-1">Base price / night (฿)</label>
          <input
            id="room-form-base-price-night"
            type="number"
            min={0}
            step="1"
            required
            value={values.basePrice}
            onChange={(e) => setValues((v) => ({ ...v, basePrice: e.target.value === "" ? "" : Number(e.target.value) }))}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream focus:outline-none focus:border-coral"
          />
        </div>
      </div>

      {mode === "edit" && (
        <p className="text-sm text-cream/50">
          {activeUnitCount ?? 0} active room{activeUnitCount === 1 ? "" : "s"} of this type. This count is computed
          from the rooms below — add, rename, or deactivate them there rather than editing a number here.
        </p>
      )}

      {error && <p className="text-sm text-coral">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
      >
        {submitting ? "Saving…" : mode === "create" ? "Create room type" : "Save changes"}
      </button>
    </form>
  );
}
