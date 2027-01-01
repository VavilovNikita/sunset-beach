import { formatMonth, MONTHS } from "@/lib/formatDate";
import Link from "next/link";
import { backendJson } from "@/lib/backendServer";
import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/rbac";
import {
  canChangeCertificateFlag,
  canChangeStaffSetup,
  canDeleteCertificates,
  canEditRoster,
  canHandleCertificates,
  canOpenRoster,
  canRecordSickLeave,
  parseRosterTab,
  visibleRosterTabs,
} from "@/lib/rosterAccess";
import MedicalCertificatesTab from "@/components/admin/MedicalCertificatesTab";
import RosterGrid from "@/components/admin/RosterGrid";
import RosterToolbar from "@/components/admin/RosterToolbar";
import ShiftCodeManager from "@/components/admin/ShiftCodeManager";
import EmployeePatternManager from "@/components/admin/EmployeePatternManager";
import CoverageRuleManager from "@/components/admin/CoverageRuleManager";
import AttendancePanel from "@/components/admin/AttendancePanel";
import ExportActualsButton from "@/components/admin/ExportActualsButton";
import TodayShiftBoard from "@/components/admin/TodayShiftBoard";
import PayRateManager from "@/components/admin/PayRateManager";
import type {
  EmployeePattern,
  MedicalCertificate,
  RosterEmployee,
  RosterMonth,
  ServerTime,
  ShiftCode,
  StaffAreaCoverageRule,
  TerminalHealth,
  TodayShiftStatus,
} from "@/lib/types";
import { hotelYearMonth } from "@/lib/hotelDate";
import type { RosterTabKey } from "@/lib/rosterAccess";

export const metadata = { title: "Roster" };

// Same "slice the ISO string, don't reformat through Date" convention TodayShiftBoard's own
// timeLabel already uses - `serverTime.now` is already the backend clock's own zone, so parsing
// it through a Date here would re-interpret it through this server's own ambient zone, exactly
// the ambient-zone dependence this diagnostic exists to avoid.
function formatServerTime(serverTime: ServerTime): string {
  const [year, month, day] = serverTime.now.slice(0, 10).split("-");
  const time = serverTime.now.slice(11, 16);
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}, ${time} (${serverTime.zone})`;
}

export default async function AdminRosterPage(
  props: {
    searchParams: Promise<{ year?: string; month?: string; tab?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // MANAGER+ or the HR director opens the page; which tabs and actions each gets is lib/rosterAccess.ts: a manager
  // without HR works with the grid and the shift codes, attendance, pay and sick leave are ADMIN and HR.
  // GET /roster/me is a different page - see app/admin/(dashboard)/schedule/page.tsx.
  const sessionUser = await requireSessionUser();
  if (!canOpenRoster(sessionUser.role, sessionUser.functions)) redirect("/admin/access-denied");
  const canEdit = canEditRoster(sessionUser.role);
  const tabs = visibleRosterTabs(sessionUser.role, sessionUser.functions);
  const changesSetup = canChangeStaffSetup(sessionUser.role);
  const sickLeave = canRecordSickLeave(sessionUser.role, sessionUser.functions);
  const handlesCertificates = canHandleCertificates(sessionUser.role, sessionUser.functions);
  const deletesCertificates = canDeleteCertificates(sessionUser.role);

  const current = hotelYearMonth(new Date());
  const year = Number(searchParams.year) || current.year;
  const month = Number(searchParams.month) || current.month;
  const tab = parseRosterTab(searchParams.tab, sessionUser.role, sessionUser.functions);

  const qs = (overrides: Partial<{ year: number; month: number; tab: RosterTabKey }>) => {
    const next = { year, month, tab, ...overrides };
    return `/admin/roster?year=${next.year}&month=${next.month}&tab=${next.tab}`;
  };

  const prevMonth = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };

  const monthSwitcher = (
    <div className="flex items-center gap-3">
      <Link href={qs(prevMonth)} className="text-sm text-sea hover:text-coral transition-colors">
        ← Prev
      </Link>
      <p className="text-sm text-cream/70 tabular-nums">
        {formatMonth(`${year}-${String(month).padStart(2, "0")}`)}
      </p>
      <Link href={qs(nextMonth)} className="text-sm text-sea hover:text-coral transition-colors">
        Next →
      </Link>
    </div>
  );

  let content: React.ReactNode;
  if (tab === "grid") {
    const [rosterMonth, shiftCodes] = await Promise.all([
      backendJson<RosterMonth>(`/roster?year=${year}&month=${month}`, { auth: true }),
      backendJson<ShiftCode[]>("/shift-codes", { auth: true }),
    ]);
    content = (
      <>
        <p className="hidden print:block font-display italic text-2xl mb-4">
          Roster — {formatMonth(`${year}-${String(month).padStart(2, "0")}`)}
        </p>
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 mb-4">
          {monthSwitcher}
          {/* Keyed by month: the copy form's source dates, its result and any error belong to the month on screen,
              and Prev / Next alone would keep them (a search-param change does not remount a client component). */}
          {canEdit && (
            <RosterToolbar key={`${year}-${month}`} year={year} month={month} isAdmin={sessionUser.role === "ADMIN"} mayExportActuals={sickLeave} />
          )}
          {/* The HR director below MANAGER has no toolbar, only the actuals file. */}
          {!canEdit && <ExportActualsButton key={`actuals-${year}-${month}`} year={year} month={month} />}
        </div>
        <p className="print:hidden text-xs text-cream/40 mb-4 max-w-2xl">
          {canEdit
            ? "Drag a shift onto an empty day for the same person to move it, onto an empty day for someone else to give it to them, or onto another person’s shift to swap. Click an empty day to assign a shift; double-click a shift (tap it on a touch screen) to lock, unlock, or remove it."
            : "Read only, except sick leave: click an empty day to mark it as MC, and double-click a sick day (tap it on a touch screen) to remove it or attach its certificate. You can see the schedule and the waiting shift requests."}
          {sickLeave
            ? " A coral coverage figure means that area is below its minimum that day - a warning, not a block. On a sick day a paperclip opens its certificate; a dashed ring means there is none."
            : " Sick days are added, moved and removed by the HR director and administrators."}
        </p>
        <RosterGrid
          data={rosterMonth}
          year={year}
          month={month}
          shiftCodes={shiftCodes}
          isAdmin={sessionUser.role === "ADMIN"}
          readOnly={!canEdit}
          canRecordSickLeave={sickLeave}
          mayHandleCertificates={handlesCertificates}
          mayDeleteCertificates={deletesCertificates}
        />
      </>
    );
  } else if (tab === "codes") {
    const shiftCodes = await backendJson<ShiftCode[]>("/shift-codes?includeRetired=true", { auth: true });
    content = <ShiftCodeManager initialCodes={shiftCodes} mayChangeCertificate={canChangeCertificateFlag(sessionUser.role)} />;
  } else if (tab === "patterns") {
    const [employees, patterns, shiftCodes] = await Promise.all([
      backendJson<RosterEmployee[]>("/roster/employees", { auth: true }),
      backendJson<EmployeePattern[]>("/employee-patterns", { auth: true }),
      backendJson<ShiftCode[]>("/shift-codes", { auth: true }),
    ]);
    content = <EmployeePatternManager employees={employees} initialPatterns={patterns} shiftCodes={shiftCodes} readOnly={!changesSetup} />;
  } else if (tab === "coverage") {
    const rules = await backendJson<StaffAreaCoverageRule[]>("/staff-area-coverage-rules", { auth: true });
    content = <CoverageRuleManager initialRules={rules} readOnly={!changesSetup} />;
  } else if (tab === "today") {
    const [statuses, health, serverTime] = await Promise.all([
      backendJson<TodayShiftStatus[]>("/attendance/today", { auth: true }),
      backendJson<TerminalHealth>("/attendance/terminal-health", { auth: true }).catch(() => null),
      // A terminal diagnostic, ADMIN only on the backend.
      sessionUser.role === "ADMIN" ? backendJson<ServerTime>("/attendance/server-time", { auth: true }) : Promise.resolve(null),
    ]);
    content = (
      <>
        {serverTime && <p className="text-xs text-cream/40 mb-4">Server time: {formatServerTime(serverTime)}</p>}
        <TodayShiftBoard initialStatuses={statuses} initialHealth={health} />
      </>
    );
  } else if (tab === "certificates") {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const mm = String(month).padStart(2, "0");
    const [rosterMonth, certificates] = await Promise.all([
      backendJson<RosterMonth>(`/roster?year=${year}&month=${month}`, { auth: true }),
      backendJson<MedicalCertificate[]>(`/medical-certificates?from=${year}-${mm}-01&to=${year}-${mm}-${lastDay}`, { auth: true }),
    ]);
    content = (
      <>
        <div className="mb-4">{monthSwitcher}</div>
        <MedicalCertificatesTab
          key={`${year}-${month}`}
          certificates={certificates}
          roster={rosterMonth}
          mayHandleFiles={handlesCertificates}
          mayDelete={deletesCertificates}
        />
      </>
    );
  } else if (tab === "attendance") {
    // The month's own list, not /roster/employees: someone deactivated during the month is on the Grid and
    // in the export, so they are here too.
    const rosterMonth = await backendJson<RosterMonth>(`/roster?year=${year}&month=${month}`, { auth: true });
    content = (
      <>
        <div className="flex flex-wrap items-center gap-6 mb-4">
          {monthSwitcher}
          <ExportActualsButton key={`${year}-${month}`} year={year} month={month} />
        </div>
        <AttendancePanel
          key={`${year}-${month}`}
          year={year}
          month={month}
          employees={rosterMonth.employees}
          readOnly={!changesSetup}
        />
      </>
    );
  } else {
    const employees = await backendJson<RosterEmployee[]>("/roster/employees", { auth: true });
    content = <PayRateManager employees={employees} readOnly={!changesSetup} />;
  }

  return (
    <div>
      <p className="print:hidden eyebrow text-sea mb-2">Staff</p>
      <h1 className="print:hidden font-display italic text-3xl mb-6">Roster</h1>

      <div className="print:hidden flex flex-wrap gap-1 border-b border-cream/10 mb-6">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={qs({ tab: t.key })}
            className={`px-4 py-2 text-sm rounded-t-lg transition-colors ${
              tab === t.key ? "bg-ink2 text-coral" : "text-cream/60 hover:text-cream"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {content}
    </div>
  );
}
