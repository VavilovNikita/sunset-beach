import { formatBaht } from "@/lib/money";
import { formatPartySize } from "@/lib/bookingPurpose";
import { billStayText, buildStayBill, guestBookingNumber, type BillLine } from "@/lib/stayBill";
import type { BookingPosOrder, Folio, FolioPayment } from "@/lib/posTypes";
import type { Booking } from "@/lib/types";

// The guest's bill for the whole stay as it prints. A pure layout: every figure is the server's (the folio's totals,
// the orders, the payments), nothing is added here. Black on white, in millimetres, like PayslipSheet. The guest's name
// may be Thai, so the font stack starts with the fonts that have Thai glyphs.
const BILL_FONT = '"Leelawadee UI", "Tahoma", "Noto Sans Thai", "Sarabun", "Thonburi", "Segoe UI", Arial, sans-serif';

export type StayBillData = { booking: Booking; folio: Folio; orders: BookingPosOrder[]; payments: FolioPayment[] };

function Lines({ lines }: { lines: BillLine[] }) {
  return (
    <>
      {lines.map((line) => (
        <tr key={line.key} className="align-top break-inside-avoid">
          <td className="py-[3px] pr-4">
            {line.label}
            {line.detail && <span className="block text-[9pt] text-black/60">{line.detail}</span>}
          </td>
          <td className="py-[3px] text-right tabular-nums whitespace-nowrap">{line.amount ?? ""}</td>
        </tr>
      ))}
    </>
  );
}

function Heading({ text }: { text: string }) {
  return (
    <tr>
      <th colSpan={2} className="text-left font-bold pt-4 pb-1 border-b border-black">
        {text}
      </th>
    </tr>
  );
}

function TotalRow({ label, amount, strong = false }: { label: string; amount: string; strong?: boolean }) {
  return (
    <tr className={`border-t border-black break-inside-avoid ${strong ? "font-bold text-[12.5pt]" : "font-semibold"}`}>
      <td className="py-1 pr-4">{label}</td>
      <td className="py-1 text-right tabular-nums whitespace-nowrap">{amount}</td>
    </tr>
  );
}

export default function StayBillSheet({ booking, folio, orders, payments, printedOn }: StayBillData & { printedOn: string }) {
  const bill = buildStayBill(booking, folio, orders, payments);
  return (
    <div className="w-full max-w-[190mm] print:w-[190mm] bg-white text-black text-[10.5pt] leading-snug" style={{ fontFamily: BILL_FONT }} data-bill={booking.id}>
      <div className="text-center space-y-0.5 mb-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.png" alt="" className="mx-auto h-[17mm] w-auto" />
        <p className="text-[13pt] font-bold">The Sunset Beach Resort &amp; Spa</p>
        <p className="text-[9.5pt]">126/9 Moo 3, Taling Ngam, Samui 84140, Thailand</p>
        <p className="text-[9.5pt]">Tel: +66 77 428 200</p>
      </div>

      <h2 className="text-[14pt] font-bold mb-2">Bill for your stay</h2>
      <div className="grid sm:grid-cols-2 print:grid-cols-2 gap-x-6 gap-y-0.5 mb-2">
        <p>
          Guest: <span className="font-semibold">{booking.guestName}</span>
        </p>
        <p>
          Booking: <span className="font-semibold">{guestBookingNumber(booking.id)}</span>
        </p>
        <p>
          Stay: <span className="font-semibold">{billStayText(booking)}</span>
        </p>
        <p>
          Printed: <span className="font-semibold">{printedOn}</span>
        </p>
        <p>
          Guests: <span className="font-semibold">{formatPartySize(booking.adults, booking.children)}</span>
        </p>
      </div>

      <table className="w-full border-collapse">
        <tbody>
          <Heading text="Charges" />
          <Lines lines={bill.charges} />
          <TotalRow label="Total" amount={formatBaht(folio.folioTotal)} />
          {bill.vatNote && (
            <tr>
              <td colSpan={2} className="text-right text-[9pt] text-black/60">
                {bill.vatNote}
              </td>
            </tr>
          )}
          {bill.payments.length > 0 && (
            <>
              <Heading text="Payments" />
              <Lines lines={bill.payments} />
            </>
          )}
          {/* The folio's total of what was taken at the desk; a room paid outside it is its own line above. */}
          <TotalRow label={Number(folio.settledOutside) > 0 ? "Paid at the hotel" : "Paid"} amount={formatBaht(folio.paidTotal)} />
          {bill.totals.map((line) => (
            <TotalRow key={line.key} label={line.label} amount={line.amount ?? ""} strong />
          ))}
        </tbody>
      </table>

      <p className="mt-6 text-[8.5pt] text-black/70">This is not a tax invoice.</p>
    </div>
  );
}
