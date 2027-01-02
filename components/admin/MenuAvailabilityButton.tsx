"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setMenuItemAvailability } from "@/lib/menuItemClient";

// Sold out for now, or back on the menu, from the list itself. One press, no question: it is undone by the next one.
export default function MenuAvailabilityButton({
  itemId,
  name,
  isAvailable,
  offLabel = "Sold out",
}: {
  itemId: string;
  name: string;
  isAvailable: boolean;
  offLabel?: string;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setSaving(true);
    setError(null);
    const result = await setMenuItemAvailability(itemId, !isAvailable);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <span className="flex flex-col items-end gap-1 shrink-0">
      <button
        type="button"
        role="switch"
        aria-checked={isAvailable}
        aria-label={`${name} is on the menu`}
        onClick={toggle}
        disabled={saving}
        className={`tap-target rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
          isAvailable ? "border-cream/20 text-cream/70 hover:border-cream/50" : "border-amber-400/50 text-amber-400 hover:border-amber-400"
        }`}
      >
        {isAvailable ? "Available" : offLabel}
      </button>
      {error && <span className="text-xs text-coral text-right max-w-[14rem]">{error}</span>}
    </span>
  );
}
