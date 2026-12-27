"use client";

// Both shift screens, when the caller's shift could not be read: never the "Open a shift" form.
export default function ShiftNotLoaded({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div role="alert" className="max-w-md space-y-3 bg-coral/10 border border-coral/30 rounded-xl p-5">
      <p className="text-sm text-coral">Couldn&rsquo;t load your shift. {error}</p>
      <p className="text-xs text-cream/60">If you have one open, it is still open. This page keeps trying by itself.</p>
      <button type="button" onClick={onRetry} className="rounded-full border border-cream/25 px-5 min-h-11 text-sm">
        Try again
      </button>
    </div>
  );
}
