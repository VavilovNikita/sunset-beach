import { shiftMoney } from "@/lib/shiftReconciliation";
import type { ShiftSummary } from "@/lib/posTypes";

// The money of one cash shift, on every screen that shows a shift (the till's, the phone's, the report): what was taken
// on orders, what was taken for bookings at the desk, and how the two make the cash that should be in the drawer. Every
// figure is the server's.
export default function ShiftMoney({ shift, className = "" }: { shift: ShiftSummary; className?: string }) {
  return (
    <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}>
      {shiftMoney(shift).map((block) => (
        <section key={block.title} className="bg-ink2/40 border border-cream/10 rounded-xl px-5 py-4">
          <h2 className="eyebrow text-cream/60 mb-3">{block.title}</h2>
          <dl className="space-y-1.5 text-sm">
            {block.rows.map((row) => (
              <div
                key={row.label}
                className={`flex items-baseline justify-between gap-4 ${row.strong ? "border-t border-cream/10 pt-1.5 font-medium" : ""}`}
              >
                <dt className={row.off ? "text-coral" : row.strong ? "text-cream" : "text-cream/60"}>{row.label}</dt>
                <dd className={`tabular-nums whitespace-nowrap ${row.off ? "text-coral" : "text-cream"}`}>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
