"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { setMenuCategoryOrder } from "@/lib/menuItemClient";
import { moved } from "@/lib/menuCategories";

// The order of the menu's categories - one for the order screen, this page and the guests' menu.
export default function MenuCategoryOrder({ categories }: { categories: string[] }) {
  const router = useRouter();
  const [order, setOrder] = useState<string[] | null>(null); // null = closed
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!order) return;
    setBusy(true);
    setError(null);
    const result = await setMenuCategoryOrder(order);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOrder(null);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOrder(categories);
        }}
        className="text-sm text-sea hover:text-coral transition-colors px-1 py-2"
      >
        Arrange categories
      </button>
      {order && (
        <ConfirmDialog
          eyebrow="Menu"
          title="Order of the categories"
          confirmLabel="Save order"
          busyLabel="Saving…"
          busy={busy}
          error={error}
          onConfirm={save}
          onBack={() => setOrder(null)}
        >
          <p className="text-sm text-cream/60">The same order on the order screen, on this page and in the guests&rsquo; menu.</p>
          <ol className="max-h-[50vh] overflow-y-auto divide-y divide-cream/10 border border-cream/10 rounded-lg">
            {order.map((category, i) => (
              <li key={category} className="flex items-center gap-2 pl-3 text-sm">
                <span className="flex-1 min-w-0 truncate">{category}</span>
                <button
                  type="button"
                  aria-label={`Move ${category} up`}
                  disabled={busy || i === 0}
                  onClick={() => setOrder(moved(order, i, -1))}
                  className="w-11 h-11 text-cream/70 hover:text-coral disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${category} down`}
                  disabled={busy || i === order.length - 1}
                  onClick={() => setOrder(moved(order, i, 1))}
                  className="w-11 h-11 text-cream/70 hover:text-coral disabled:opacity-30"
                >
                  ↓
                </button>
              </li>
            ))}
          </ol>
        </ConfirmDialog>
      )}
    </>
  );
}
