"use client";

import Link from "next/link";
import StayBillSheet, { type StayBillData } from "@/components/admin/StayBillSheet";

// The print view of a guest's bill, the same way as PayslipPrintView: our own page, printed by the browser from a
// button (never on load), "Save as PDF" is the browser's own destination. Everything but the sheet is print:hidden.
const PRINT_CSS = `
@page { size: A4 portrait; margin: 10mm; }
@media print {
  html, body { background: #fff !important; color: #000 !important; }
}
`;

// data is null when any part of the bill could not be read: a bill with lines missing must not reach a guest.
export default function StayBillPrintView({
  data,
  error,
  backHref,
  printedOn,
}: {
  data: StayBillData | null;
  error?: string;
  backHref: string;
  printedOn: string;
}) {
  return (
    <div>
      <style>{PRINT_CSS}</style>
      <div className="print:hidden mb-6 flex flex-wrap items-center gap-4 max-w-[190mm]">
        <div className="mr-auto">
          <p className="eyebrow text-sea mb-1">Reservation</p>
          <h1 className="font-display italic text-2xl">Bill for the guest</h1>
          <p className="text-xs text-cream/50 mt-1">
            Choose &ldquo;Save as PDF&rdquo; as the destination to keep a copy or send it.
          </p>
        </div>
        <Link href={backHref} className="text-sm text-cream/60 hover:text-cream transition-colors">
          Back
        </Link>
        {data && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium"
          >
            Print / Save as PDF
          </button>
        )}
      </div>

      {data?.folio.overstayIncludesTonight && (
        <p className="print:hidden mb-4 max-w-[190mm] text-sm text-amber-400">
          Tonight is included in the overstay nights. If the guest leaves today, check them out first and print the bill
          after - tonight then comes off.
        </p>
      )}

      {data ? (
        <div className="overflow-x-auto print:overflow-visible">
          <div className="bg-white shadow-lg print:shadow-none p-4 sm:p-6 print:p-0 max-w-[calc(190mm+3rem)] print:w-[190mm] print:max-w-none">
            <StayBillSheet {...data} printedOn={printedOn} />
          </div>
        </div>
      ) : (
        <p role="alert" className="text-sm text-coral">
          Couldn&apos;t load the whole bill, so there is nothing to print: {error}
        </p>
      )}
    </div>
  );
}
