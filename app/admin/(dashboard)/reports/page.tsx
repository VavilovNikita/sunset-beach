import TabRow from "@/components/admin/TabRow";
import { pillClass, tabClass } from "@/lib/ui";
import Link from "next/link";
import { requireRoleAtLeast } from "@/lib/rbac";
import { hotelDateKey } from "@/lib/dashboardOps";
import { parseNightAuditDateParam } from "@/lib/nightAudit";
import {
  GUEST_LTV_LIMIT_OPTIONS,
  isRangeInverted,
  parseForecastRange,
  parseGuestLtvLimit,
  parseReportRange,
  forecastQuickRanges,
  quickRanges,
  validDateKey,
  type ReportRange,
} from "@/lib/reports";
import { MANAGER_REPORT_SECTIONS } from "@/lib/managerReport";
import {
  REPORT_TABS,
  parseManagerSection,
  parseReportTab,
  reportsHiddenFields,
  reportsHref,
  type ReportsParamName,
  type ReportsState,
} from "@/lib/reportsTabs";
import ManagerReportView from "@/components/admin/ManagerReportView";
import BookingTrackerPanel from "@/components/admin/reports/BookingTrackerPanel";
import FutureBookingsPanel from "@/components/admin/reports/FutureBookingsPanel";
import { futureQuery, futureStatusesParam, parseFutureRange, parseFutureStatuses } from "@/lib/futureBookings";
import { parseTrackerParams, trackerQuery } from "@/lib/bookingTracker";
import { ForecastSection, LedgerSection, RevenueStatisticSection, TrialBalanceSection } from "@/components/admin/reports/accountingSections";
import {
  GuestLtvSection,
  MarketSegmentSection,
  OccupancySection,
  SalesMixSection,
  TopProductionSection,
  load,
} from "@/components/admin/reports/sections";
import type {
  BookingTrackerReport,
  ForecastReport,
  FutureBookingsReport,
  GuestLtvReport,
  JournalEntry,
  ManagerReport,
  MarketSegmentReport,
  OccupancyReport,
  PosSalesMixReport,
  RevenueStatisticReport,
  TopProductionReport,
  TrialBalanceReport,
} from "@/lib/types";

export const metadata = { title: "Reports" };

// Every report here is MANAGER+ (same floor as the revenue export), one report per tab, and a tab
// loads only its own report - one failing shows its error on its own tab. Parameters: the manager
// report has ?date=, occupancy / top production / market segment / sales mix share ?from=&to=,
// the revenue statistic, forecast and ledger too, the trial balance has ?asOf=, guest LTV has ?limit=. All of them stay in the address across tabs, and each tab's form sends
// the others as hidden inputs, so changing one never resets another. Every figure is the server's;
// nothing is summed here.
export default async function ReportsPage(
  props: {
    searchParams: Promise<{
      tab?: string;
      section?: string;
      date?: string;
      from?: string;
      to?: string;
      limit?: string;
      fromMonth?: string;
      toMonth?: string;
      stayMonth?: string;
      status?: string | string[];
      asOf?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  await requireRoleAtLeast("MANAGER");

  const tab = parseReportTab(searchParams.tab);
  const date = parseNightAuditDateParam(searchParams.date);
  const section = parseManagerSection(searchParams.section);
  const range = parseReportRange(searchParams.from, searchParams.to, hotelDateKey(new Date()));
  const forecastRange = parseForecastRange(searchParams.from, searchParams.to, hotelDateKey(new Date()));
  const asOf = validDateKey(searchParams.asOf);
  const limit = parseGuestLtvLimit(searchParams.limit);
  const trackerParams = parseTrackerParams(searchParams);
  const futureStatuses = parseFutureStatuses(searchParams.status);
  const futureRange = parseFutureRange(searchParams.from, searchParams.to, hotelDateKey(new Date()));

  // Only what somebody actually chose goes into the address; the rest keeps its server default.
  const state: ReportsState = {
    tab,
    date: date ?? undefined,
    section: MANAGER_REPORT_SECTIONS.some((x) => x.key === searchParams.section) ? section : undefined,
    from: searchParams.from && searchParams.to ? range.from : undefined,
    to: searchParams.from && searchParams.to ? range.to : undefined,
    limit: searchParams.limit ? String(limit) : undefined,
    fromMonth: trackerParams.fromMonth,
    toMonth: trackerParams.toMonth,
    stayMonth: trackerParams.stayMonth,
    status: futureStatusesParam(futureStatuses),
    asOf: asOf ?? undefined,
  };

  let content: React.ReactNode;
  if (tab === "manager") {
    const report = await load<ManagerReport>(date ? `/reports/manager?date=${date}` : "/reports/manager");
    content = (
      <>
        <p className="text-sm text-cream/60 mb-6">
          One night&apos;s rooms, guests, bookings and room revenue, beside the same calendar date last year. Room
          revenue is the agreed room price, not money collected.
        </p>
        <form method="get" className="flex items-end gap-3 mb-8">
          <HiddenFields state={state} own={["date"]} />
          <div>
            <label htmlFor="reports-night-of" className="eyebrow text-cream/60 block mb-1">Night of</label>
            <input
              id="reports-night-of"
              type="date"
              name="date"
              defaultValue={report.ok ? report.data.date : date ?? undefined}
              className={inputClass}
            />
          </div>
          <button type="submit" className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm">
            View
          </button>
          {date && (
            <Link href={reportsHref(state, { date: undefined })} className="text-sm text-cream/60 hover:text-coral py-2">
              Today
            </Link>
          )}
        </form>
        {report.ok ? (
          <>
            <div className="flex flex-wrap gap-2 mb-6">
              {MANAGER_REPORT_SECTIONS.map((x) => (
                <Link
                  key={x.key}
                  href={reportsHref(state, { section: x.key })}
                  className={pillClass(section === x.key)}
                >
                  {x.title}
                </Link>
              ))}
            </div>
            <ManagerReportView report={report.data} section={section} />
          </>
        ) : (
          <p className="text-sm text-coral">Couldn&apos;t load the manager report: {report.error}</p>
        )}
      </>
    );
  } else if (tab === "tracker") {
    // The booking tracker is a stay-month report (?fromMonth=&toMonth=&stayMonth=), not a day range; without them the
    // server's own default season applies. The panel keeps the last good figures if a later reload fails.
    const query = trackerQuery(trackerParams);
    const result = await load<BookingTrackerReport>(`/reports/booking-tracker${query ? `?${query}` : ""}`);
    content = <BookingTrackerPanel result={result} state={state} today={hotelDateKey(new Date())} />;
  } else if (tab === "future") {
    // Arrivals by status. from/to are the same address parameters the other day-range tabs use; here a missing pair means
    // today .. +90 days (the server's own default), which the form shows filled in.
    const result =
      futureRange.from > futureRange.to
        ? ({ ok: false, error: "From must be on or before To." } as const)
        : await load<FutureBookingsReport>(`/reports/future-bookings?${futureQuery(futureRange, futureStatuses)}`);
    content = <FutureBookingsPanel result={result} state={state} range={futureRange} statuses={futureStatuses} />;
  } else if (tab === "guests") {
    const result = await load<GuestLtvReport>(`/reports/guest-ltv?limit=${limit}`);
    content = (
      <>
        <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
          <HiddenFields state={state} own={["limit"]} />
          <div>
            <label htmlFor="reports-show-top" className="eyebrow text-cream/60 block mb-1">Show top</label>
            <select id="reports-show-top" name="limit" defaultValue={limit} className="bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm">
              {GUEST_LTV_LIMIT_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} guests
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm">
            View
          </button>
        </form>
        <GuestLtvSection result={result} />
      </>
    );
  } else if (tab === "trial") {
    const shown = asOf ?? hotelDateKey(new Date());
    const result = await load<TrialBalanceReport>(`/reports/trial-balance?asOf=${shown}`);
    content = (
      <>
        <p className="text-sm text-cream/60 mb-6">
          Every account of the ledger with its debits and credits up to and including one date. It covers only what has
          happened since the ledger began - nothing earlier was entered - and it need not equal the revenue statistic: here
          a room counts when it is paid, there night by night.
        </p>
        <form method="get" className="flex items-end gap-3 mb-8">
          <HiddenFields state={state} own={["asOf"]} />
          <div>
            <label className="block"><span className="eyebrow text-cream/60 block mb-1">As of</span>
            <input type="date" name="asOf" defaultValue={shown} className={inputClass} /></label>
          </div>
          <button type="submit" className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm">
            View
          </button>
        </form>
        <TrialBalanceSection result={result} />
      </>
    );
  } else {
    const shown = tab === "forecast" ? forecastRange : range;
    const query = `from=${shown.from}&to=${shown.to}`;
    const inverted = isRangeInverted(shown);
    let report: React.ReactNode = null;
    if (!inverted) {
      if (tab === "occupancy") report = <OccupancySection result={await load<OccupancyReport>(`/reports/occupancy?${query}`)} />;
      else if (tab === "production")
        report = <TopProductionSection result={await load<TopProductionReport>(`/reports/top-production?${query}`)} />;
      else if (tab === "segments")
        report = <MarketSegmentSection result={await load<MarketSegmentReport>(`/reports/market-segment?${query}`)} />;
      else if (tab === "forecast") report = <ForecastSection result={await load<ForecastReport>(`/reports/forecast?${query}`)} />;
      else if (tab === "revenue")
        report = (
          <RevenueStatisticSection result={await load<RevenueStatisticReport>(`/reports/revenue-statistic?${query}`)} query={query} />
        );
      else if (tab === "ledger") report = <LedgerSection result={await load<JournalEntry[]>(`/ledger/entries?${query}`)} />;
      else report = <SalesMixSection result={await load<PosSalesMixReport>(`/reports/pos-sales-mix?${query}`)} />;
    }
    content = (
      <>
        {(tab === "occupancy" || tab === "production" || tab === "segments") && (
          <p className="text-sm text-cream/60 mb-6">
            Room reports count every night of every booking that isn&apos;t cancelled, with both dates included as
            nights. Bookings marked no-show are not counted. Room revenue is the agreed room price, not money collected.
          </p>
        )}
        <RangeForm
          state={state}
          range={shown}
          presets={(tab === "forecast" ? forecastQuickRanges : quickRanges)(hotelDateKey(new Date()))}
        />
        {inverted ? (
          <p className="text-sm text-coral mb-8">&ldquo;From&rdquo; must be on or before &ldquo;To&rdquo;.</p>
        ) : (
          report
        )}
      </>
    );
  }

  return (
    <div className="max-w-7xl">
      <div className="mb-6">
        <p className="eyebrow text-sea mb-2">Reports</p>
        <h1 className="font-display italic text-3xl">Reports</h1>
      </div>

      <TabRow current={tab}>
        {REPORT_TABS.map((t) => (
          <Link
            key={t.key}
            href={reportsHref(state, { tab: t.key })}
            aria-current={tab === t.key ? "page" : undefined}
            className={tabClass(tab === t.key)}
          >
            {t.label}
          </Link>
        ))}
      </TabRow>

      <div className={tab === "tracker" || tab === "future" || tab === "ledger" ? "" : "max-w-4xl"}>{content}</div>
    </div>
  );
}

const inputClass = "bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-cream text-sm focus:outline-none focus:border-coral";

function HiddenFields({ state, own }: { state: ReportsState; own: ReportsParamName[] }) {
  return (
    <>
      {reportsHiddenFields(state, own).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

function RangeForm({
  state,
  range,
  presets,
}: {
  state: ReportsState;
  range: ReportRange;
  presets: { label: string; range: ReportRange }[];
}) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3 mb-8">
      <HiddenFields state={state} own={["from", "to"]} />
      <div>
        <label htmlFor="reports-from" className="eyebrow text-cream/60 block mb-1">From</label>
        <input id="reports-from" type="date" name="from" defaultValue={range.from} className={inputClass} />
      </div>
      <div>
        <label htmlFor="reports-to" className="eyebrow text-cream/60 block mb-1">To</label>
        <input id="reports-to" type="date" name="to" defaultValue={range.to} className={inputClass} />
      </div>
      <button type="submit" className="rounded-full border border-cream/20 hover:border-coral px-4 py-2 text-sm">
        View
      </button>
      <div className="flex flex-wrap gap-2">
        {presets.map((q) => (
          <Link
            key={q.label}
            href={reportsHref(state, { from: q.range.from, to: q.range.to })}
            className={pillClass(q.range.from === range.from && q.range.to === range.to)}
          >
            {q.label}
          </Link>
        ))}
      </div>
    </form>
  );
}
