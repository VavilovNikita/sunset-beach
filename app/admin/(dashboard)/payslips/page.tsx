import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction } from "@/lib/rbac";
import PayslipsBoard from "@/components/admin/PayslipsBoard";
import { hotelDateKey } from "@/lib/hotelDate";
import { isValidPeriod } from "@/lib/payslips";
import type { PayslipSummary, RosterEmployee } from "@/lib/types";

// ADMIN or the HR job function - not "MANAGER+ or HR": a salary is more sensitive than a medical certificate, and the
// server answers 403 to a manager without HR on every payslip route. Sent away here too (a hidden link is not access control).
export default async function PayslipsPage({ searchParams }: { searchParams: { period?: string } }) {
  await requireRoleAtLeastOrFunction("ADMIN", "HR");

  const currentPeriod = hotelDateKey(new Date()).slice(0, 7);
  const period = isValidPeriod(searchParams.period) ? searchParams.period : currentPeriod;

  // GET /roster/employees is readable by the HR function as well as MANAGER+. It feeds the "New payslip" picker only,
  // so a failure there costs the picker's choices, not the page.
  const [slips, employees] = await Promise.all([
    backendJson<PayslipSummary[]>(`/payslips?period=${encodeURIComponent(period)}`, { auth: true }),
    backendJsonOrDefault<RosterEmployee[] | null>("/roster/employees", null, { auth: true }),
  ]);

  return (
    <div className="max-w-5xl">
      <div className="mb-8">
        <p className="eyebrow text-sea mb-2">Staff</p>
        <h1 className="font-display italic text-3xl">Payslips</h1>
        <p className="text-sm text-cream/60 mt-3">
          Enter a month&rsquo;s pay by hand, issue it and print it or save it as a PDF. The system keeps every issued slip and prints it
          again exactly as it was. Nothing is worked out from the roster or attendance.
        </p>
      </div>
      <PayslipsBoard
        key={period}
        period={period}
        currentPeriod={currentPeriod}
        initialSlips={slips}
        employees={employees === null ? null : employees.map((e) => ({ id: e.id, name: e.name }))}
      />
    </div>
  );
}
