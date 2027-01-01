"use client";

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { onDiscardQuestion } from "@/lib/dialogKeys";

// Escape in a dialog or side panel where something has been typed: asked before it closes (lib/dialogKeys.ts).
export default function DiscardTypedText() {
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  useEffect(() => onDiscardQuestion((close) => setDiscard(() => close)), []);
  if (!discard) return null;
  return (
    // Above every other overlay, wherever that one stands in the page.
    <div className="relative z-[70]">
      <ConfirmDialog
        eyebrow="Not saved"
        title="Close without saving?"
        confirmLabel="Close without saving"
        backLabel="Keep editing"
        busy={false}
        error={null}
        onConfirm={() => {
          setDiscard(null);
          discard();
        }}
        onBack={() => setDiscard(null)}
      >
        <p className="text-sm text-cream/60">What you typed here will be lost.</p>
      </ConfirmDialog>
    </div>
  );
}
