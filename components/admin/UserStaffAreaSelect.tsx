"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STAFF_AREAS, STAFF_AREA_LABELS } from "@/lib/rosterGrid";
import { updateUserStaffArea } from "@/lib/rosterClient";
import type { StaffArea } from "@/lib/types";

// The department a person is listed under here, on the roster and in the exports.
export default function UserStaffAreaSelect({ userId, current }: { userId: string; current: StaffArea | null }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const select = e.target;
    setSaving(true);
    setError(null);
    const result = await updateUserStaffArea(userId, (select.value || null) as StaffArea | null);
    setSaving(false);
    if (!result.ok) {
      select.value = current ?? "";
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <span>
      <select
        aria-label="Department"
        defaultValue={current ?? ""}
        onChange={handleChange}
        disabled={saving}
        className="bg-ink2 border border-cream/20 rounded-lg px-2 py-1 text-xs disabled:opacity-50"
      >
        <option value="">No area set</option>
        {STAFF_AREAS.map((area) => (
          <option key={area} value={area}>
            {STAFF_AREA_LABELS[area]}
          </option>
        ))}
      </select>
      {error && <span className="block text-xs text-coral mt-1">{error}</span>}
    </span>
  );
}
