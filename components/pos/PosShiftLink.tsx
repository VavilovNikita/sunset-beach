import Link from "next/link";

// The board's way to the shift screen. Without it a cashier with an open shift had to know its address: the only
// link there was the one offered when a payment was refused for want of a shift.
// `hasOwnShift` is null when it could not be read - then the line claims nothing.
export default function PosShiftLink({ hasOwnShift }: { hasOwnShift: boolean | null }) {
  const state = hasOwnShift === null ? "Shift" : hasOwnShift ? "Your shift is open" : "You have no open shift";
  const action = hasOwnShift === null ? "View" : hasOwnShift ? "View or close" : "Open one";
  return (
    <Link
      href="/pos/shifts"
      className="mx-4 mt-4 min-h-11 flex items-center justify-between gap-3 rounded-xl border border-cream/15 active:border-cream/40 transition-colors px-4 text-sm"
    >
      <span className="text-cream/70">{state}</span>
      <span className="text-sea shrink-0">{action} →</span>
    </Link>
  );
}
