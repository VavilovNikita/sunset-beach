import { formatDate, formatTimestampDate } from "@/lib/formatDate";
import { formatSlipAmount, linesOfSide, periodRangeText } from "@/lib/payslips";
import type { Payslip } from "@/lib/types";

// One payslip as it prints: the hotel's own Excel layout. A pure layout of a slip the server already holds -
// every figure on it (lines, totals) is the server's string, nothing is added here. Black on white, in
// millimetres, so the page looks the same in the preview as on paper. The Thai text needs a font with Thai
// glyphs: the stack lists the ones Windows, macOS and Linux ship before falling back.
const SLIP_FONT = '"Leelawadee UI", "Tahoma", "Noto Sans Thai", "Sarabun", "Thonburi", "Segoe UI", Arial, sans-serif';

const CELL = "border border-black px-2 py-[3px] align-middle";

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-1">
      <span className="w-[24mm] shrink-0">{label}</span>
      <span className="shrink-0">:</span>
      <span className="font-semibold break-words">{value || " "}</span>
    </div>
  );
}

export default function PayslipSheet({ slip }: { slip: Payslip }) {
  const income = linesOfSide(slip, "INCOME");
  const deduction = linesOfSide(slip, "DEDUCTION");
  const rows = Math.max(income.length, deduction.length);
  const mark = slip.status === "VOID" ? "VOID" : slip.status === "DRAFT" ? "DRAFT" : null;

  return (
    <div className="relative bg-white text-black text-[10.5pt] leading-tight" style={{ fontFamily: SLIP_FONT, width: "190mm" }} data-payslip={slip.id}>
      <div className="text-center space-y-0.5 mb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.png" alt="" className="mx-auto h-[17mm] w-auto" />
        <p className="text-[13pt] font-bold">{slip.title}</p>
        <p className="font-semibold">{slip.companyNameTh}</p>
        <p className="text-[9.5pt]">{slip.addressTh}</p>
        <p className="text-[9.5pt]">{slip.addressEn}</p>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 mb-2">
        <InfoRow label="Name" value={slip.employeeName} />
        <InfoRow label="Month" value={periodRangeText(slip.period)} />
        <InfoRow label="Department" value={slip.department ?? ""} />
        <InfoRow label="Join Date" value={slip.joinDate ? formatDate(slip.joinDate) : ""} />
        <InfoRow label="Position" value={slip.position ?? ""} />
        <InfoRow label="Code Name" value={slip.codeName ?? ""} />
      </div>

      <table className="w-full border-collapse table-fixed">
        <colgroup>
          <col style={{ width: "32%" }} />
          <col style={{ width: "18%" }} />
          <col style={{ width: "32%" }} />
          <col style={{ width: "18%" }} />
        </colgroup>
        <thead>
          <tr className="font-bold text-center">
            <th className={CELL}>Income</th>
            <th className={CELL}>Amount</th>
            <th className={CELL}>Deduction</th>
            <th className={CELL}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}>
              <td className={CELL}>{income[i]?.displayLabel ?? " "}</td>
              <td className={`${CELL} text-right tabular-nums`}>{income[i] ? formatSlipAmount(income[i].amount) : ""}</td>
              <td className={CELL}>{deduction[i]?.displayLabel ?? " "}</td>
              <td className={`${CELL} text-right tabular-nums`}>{deduction[i] ? formatSlipAmount(deduction[i].amount) : ""}</td>
            </tr>
          ))}
          <tr>
            <td className={`${CELL} font-semibold`}>Total Income</td>
            <td className={`${CELL} text-right tabular-nums font-semibold`}>{formatSlipAmount(slip.totalIncome)}</td>
            <td className={`${CELL} font-semibold`}>Total Deduction</td>
            <td className={`${CELL} text-right tabular-nums font-semibold`}>{formatSlipAmount(slip.totalDeduction)}</td>
          </tr>
          <tr>
            <td className={CELL}>{" "}</td>
            <td className={CELL} />
            <td className={`${CELL} font-bold`}>Net Income</td>
            <td className={`${CELL} text-right tabular-nums font-bold`}>{formatSlipAmount(slip.netIncome)}</td>
          </tr>
        </tbody>
      </table>

      {mark && (
        <div aria-hidden className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
          <span className="-rotate-[22deg] border-[6px] border-black/25 px-8 py-2 text-[64pt] font-bold tracking-[0.2em] text-black/25">{mark}</span>
        </div>
      )}
      {slip.status === "VOID" && slip.voidReason && (
        <p className="mt-2 text-[8.5pt] text-black/70">
          Void{slip.voidedAt ? ` ${formatTimestampDate(slip.voidedAt)}` : ""}: {slip.voidReason}
        </p>
      )}
    </div>
  );
}
