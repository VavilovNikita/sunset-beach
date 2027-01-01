"use client";

import Link from "next/link";
import PayslipSheet from "@/components/admin/PayslipSheet";
import type { Payslip } from "@/lib/types";

// The print view of one slip or of a whole month: our own page, printed by the browser (window.print() from a button -
// never automatically). "Save as PDF" is the browser's own destination, so there is no PDF library anywhere. A4
// portrait, one slip per page in the top half; everything but the sheets is print:hidden, and the page is white
// whatever the admin's dark theme says.
const PRINT_CSS = `
@page { size: A4 portrait; margin: 10mm; }
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  .payslip-page { break-after: page; page-break-after: always; }
  .payslip-page:last-child { break-after: auto; page-break-after: auto; }
}
`;

export default function PayslipPrintView({ slips, backHref, heading }: { slips: Payslip[]; backHref: string; heading: string }) {
  return (
    <div>
      <style>{PRINT_CSS}</style>
      <div className="print:hidden mb-6 flex flex-wrap items-center gap-4 max-w-[190mm]">
        <div className="mr-auto">
          <p className="eyebrow text-sea mb-1">Staff</p>
          <h1 className="font-display italic text-2xl">{heading}</h1>
          <p className="text-xs text-cream/50 mt-1">
            {slips.length} {slips.length === 1 ? "payslip" : "payslips"}, one per A4 page. Choose &ldquo;Save as PDF&rdquo; as the destination to keep a copy.
          </p>
        </div>
        <Link href={backHref} className="text-sm text-cream/60 hover:text-cream transition-colors">
          Back
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={slips.length === 0}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          Print / Save as PDF
        </button>
      </div>

      {slips.length === 0 && <p className="print:hidden text-sm text-cream/60">There is nothing to print for this month.</p>}

      {/* A sheet is 190 mm wide: on a phone it scrolls inside its own box, not with the page. */}
      <div className="space-y-8 print:space-y-0 overflow-x-auto print:overflow-visible">
        {slips.map((slip) => (
          <div key={slip.id} className="payslip-page bg-white p-0 print:p-0 shadow-lg print:shadow-none" style={{ width: "190mm", height: "270mm", overflow: "hidden" }}>
            <PayslipSheet slip={slip} />
          </div>
        ))}
      </div>
    </div>
  );
}
