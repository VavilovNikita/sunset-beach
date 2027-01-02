import RevenueWorkbookButton from "@/components/admin/reports/RevenueWorkbookButton";
import type { Loaded } from "@/components/admin/reports/sections";
import { formatDate } from "@/lib/formatDate";
import { balanceSide,
  LEDGER_MAX_ENTRIES,
  LEDGER_SOURCE_LABELS,
  REVENUE_CODE_LABELS,
  formatBaht,
  formatPercent,
  formatRate,
} from "@/lib/reports";
import type {
  ForecastReport,
  ForecastRow,
  JournalEntry,
  RevenueStatisticReport,
  RevenueStatisticRow,
  TrialBalanceReport,
} from "@/lib/types";

// The accounting tabs of /admin/reports and the forecast. Every figure and every total is the server's; nothing is
// added up here. Read only: the ledger tab has no way to reverse or add an entry, on purpose.

const th = "px-4 py-2 font-normal eyebrow text-cream/50";
const td = "px-4 py-2";
const num = `${td} text-right whitespace-nowrap`;
const hint = "text-sm text-cream/60 mb-4";

// An account side with nothing on it reads better blank than as ฿0.
function side(amount: string): string {
  return Number(amount) === 0 ? "" : formatBaht(amount);
}

export function RevenueStatisticSection({ result, query }: { result: Loaded<RevenueStatisticReport>; query: string }) {
  return (
    <section className="mb-8">
      <p className={hint}>
        What the hotel earned in the period, by where it came from, with the VAT already inside the prices shown apart. Rooms
        count night by night at the agreed price, food, drinks and spa on the day the order was paid. It is not money
        collected - that is the workbook below.
      </p>
      {!result.ok ? (
        <p className="text-sm text-coral">Couldn&apos;t load the revenue statistic: {result.error}</p>
      ) : (
        <div className="border border-cream/10 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left">
              <tr className="border-b border-cream/10">
                <th className={th}>Revenue</th>
                <th className={`${th} text-right`}>Gross</th>
                <th className={`${th} text-right`}>VAT {formatRate(result.data.vatRate)}</th>
                <th className={`${th} text-right`}>Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/10">
              {result.data.rows.map((row) => (
                <RevenueRow key={row.code} label={row.code ? REVENUE_CODE_LABELS[row.code] : ""} row={row} />
              ))}
            </tbody>
            <tfoot>
              <RevenueRow label="Total" row={result.data.total} className="border-t border-cream/20 font-medium" />
            </tfoot>
          </table>
        </div>
      )}
      <div className="mt-6">
        <p className="text-sm text-cream/60 mb-2">
          Money received in the same period, payment by payment, for the bookkeeper.
        </p>
        <RevenueWorkbookButton query={query} />
      </div>
    </section>
  );
}

function RevenueRow({ label, row, className }: { label: string; row: RevenueStatisticRow; className?: string }) {
  return (
    <tr className={className}>
      <td className={td}>{label}</td>
      <td className={num}>{formatBaht(row.gross)}</td>
      <td className={num}>{formatBaht(row.vat)}</td>
      <td className={num}>{formatBaht(row.net)}</td>
    </tr>
  );
}

export function TrialBalanceSection({ result }: { result: Loaded<TrialBalanceReport> }) {
  if (!result.ok) return <p className="text-sm text-coral">Couldn&apos;t load the trial balance: {result.error}</p>;
  return (
    <section className="mb-8">
      {!result.data.balanced && (
        <p role="alert" className="text-sm text-coral mb-3">
          Debits and credits are not equal. Tell the developer before using these figures.
        </p>
      )}
      <div className="border border-cream/10 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left">
            <tr className="border-b border-cream/10">
              <th className={th}>Code</th>
              <th className={th}>Account</th>
              <th className={`${th} text-right`}>Debit</th>
              <th className={`${th} text-right`}>Credit</th>
              <th className={`${th} text-right`}>Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/10">
            {result.data.rows.map((row) => (
              <tr key={row.accountCode}>
                <td className={`${td} text-cream/40`}>{row.accountCode}</td>
                <td className={td}>{row.accountName}</td>
                <td className={num}>{side(row.totalDebit)}</td>
                <td className={num}>{side(row.totalCredit)}</td>
                <td className={num}>
                  {formatBaht(row.balance.replace("-", ""))}
                  <span className="text-xs text-cream/40 ml-2">{balanceSide(row.balance, row.normalBalance)}</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-cream/20 font-medium">
              <td className={td} />
              <td className={td}>Total</td>
              <td className={num}>{formatBaht(result.data.totalDebit)}</td>
              <td className={num}>{formatBaht(result.data.totalCredit)}</td>
              <td className={td} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-cream/40 mt-2">
        Dr and Cr say which side the balance stands on. Guest Ledger on Cr means guests have paid more in advance than they owe.
      </p>
    </section>
  );
}

export function ForecastSection({ result }: { result: Loaded<ForecastReport> }) {
  return (
    <section className="mb-8">
      <p className={hint}>
        Arrivals, departures and rooms occupied for each day, from the bookings as they stand now. No-shows are not in the
        occupied rooms. Out of order is rooms blocked that day; a vacant figure below zero means more rooms are sold than
        there are.
      </p>
      {!result.ok ? (
        <p className="text-sm text-coral">Couldn&apos;t load the forecast: {result.error}</p>
      ) : (
        <>
          <ForecastTable
            rows={result.data.days.map((day) => ({ key: day.date, date: day.date, row: day.total }))}
          />
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-sea hover:text-coral transition-colors mb-3">By room type</summary>
            <ForecastTable
              byType
              rows={result.data.days.flatMap((day) =>
                day.rooms.map((row, i) => ({ key: `${day.date}-${row.roomId}`, date: i === 0 ? day.date : null, row }))
              )}
            />
          </details>
        </>
      )}
    </section>
  );
}

function ForecastTable({ rows, byType = false }: { rows: { key: string; date: string | null; row: ForecastRow }[]; byType?: boolean }) {
  return (
    <div className="border border-cream/10 rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left">
          <tr className="border-b border-cream/10">
            <th className={th}>Date</th>
            {byType && <th className={th}>Room type</th>}
            <th className={`${th} text-right`}>Arrivals</th>
            <th className={`${th} text-right`}>Departures</th>
            <th className={`${th} text-right`}>Occupied</th>
            <th className={`${th} text-right`}>Out of order</th>
            <th className={`${th} text-right`}>Vacant</th>
            <th className={`${th} text-right`}>Occupancy</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-cream/10">
          {rows.map(({ key, date, row }) => (
            <tr key={key}>
              <td className={`${td} whitespace-nowrap`}>{date ? formatDate(date) : ""}</td>
              {byType && <td className={td}>{row.roomName}</td>}
              <td className={num}>{row.arrivals}</td>
              <td className={num}>{row.departures}</td>
              <td className={num}>
                {row.occupied} / {row.totalRooms}
              </td>
              <td className={num}>{row.outOfOrder}</td>
              <td className={`${num} ${row.vacant < 0 ? "text-coral" : ""}`}>{row.vacant}</td>
              <td className={num}>{formatPercent(row.occupancyPercent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LedgerSection({ result }: { result: Loaded<JournalEntry[]> }) {
  return (
    <section className="mb-8">
      <p className={hint}>
        Every entry of the ledger dated in the period, oldest first. Entries are made by the system when something is paid or
        closed and are never changed; a mistake is put right by a second entry that reverses the first. This list is for
        reading only.
      </p>
      {!result.ok ? (
        <p className="text-sm text-coral">Couldn&apos;t load the ledger: {result.error}</p>
      ) : result.data.length === 0 ? (
        <p className="text-sm text-cream/60">No entries in this period.</p>
      ) : (
        <>
          {result.data.length > LEDGER_MAX_ENTRIES && (
            <p className="text-sm text-amber-400 mb-3">
              Showing the first {LEDGER_MAX_ENTRIES} of {result.data.length} entries. Choose a shorter period to see the rest.
            </p>
          )}
          <div className="border border-cream/10 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left">
                <tr className="border-b border-cream/10">
                  <th className={th}>Date</th>
                  <th className={th}>Entry</th>
                  <th className={th}>Account</th>
                  <th className={`${th} text-right`}>Debit</th>
                  <th className={`${th} text-right`}>Credit</th>
                </tr>
              </thead>
              {result.data.slice(0, LEDGER_MAX_ENTRIES).map((entry) => (
                <tbody key={entry.id} className="border-t border-cream/10">
                  {entry.lines.map((line, i) => (
                    <tr key={i} className="align-top">
                      {i === 0 && (
                        <>
                          <td rowSpan={entry.lines.length} className={`${td} whitespace-nowrap`}>
                            {formatDate(entry.entryDate)}
                          </td>
                          <td rowSpan={entry.lines.length} className={td}>
                            {entry.description}
                            <div className="text-xs text-cream/40">
                              {LEDGER_SOURCE_LABELS[entry.sourceType]}
                              {entry.reversesEntryId && " · Reverses an earlier entry"}
                              {entry.reversedByEntryId && " · Reversed"}
                            </div>
                          </td>
                        </>
                      )}
                      <td className={td}>
                        <span className="text-cream/40 mr-2">{line.accountCode}</span>
                        {line.accountName}
                      </td>
                      <td className={num}>{side(line.debit)}</td>
                      <td className={num}>{side(line.credit)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
    </section>
  );
}
