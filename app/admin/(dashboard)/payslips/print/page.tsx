import { redirect } from "next/navigation";
import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction } from "@/lib/rbac";
import PayslipPrintView from "@/components/admin/PayslipPrintView";
import { isValidPeriod, periodLabel, printableOfMonth } from "@/lib/payslips";
import type { Payslip, PayslipSummary } from "@/lib/types";

export const metadata = { title: "Print payslips" };

// "Print all": the month's issued slips and drafts (a draft prints with its DRAFT mark), never a void one, ordered by
// employee as the list is. A missing or odd ?period= goes back to the list.
export default async function PayslipsPrintMonthPage(props: { searchParams: Promise<{ period?: string }> }) {
  const searchParams = await props.searchParams;
  await requireRoleAtLeastOrFunction("ADMIN", "HR");
  const period = searchParams.period;
  if (!isValidPeriod(period)) redirect("/admin/payslips");

  const summaries = printableOfMonth(await backendJson<PayslipSummary[]>(`/payslips?period=${encodeURIComponent(period)}`, { auth: true }));
  const slips = await Promise.all(summaries.map((s) => backendJson<Payslip>(`/payslips/${encodeURIComponent(s.id)}`, { auth: true })));
  return <PayslipPrintView slips={slips} backHref={`/admin/payslips?period=${period}`} heading={`Payslips - ${periodLabel(period)}`} />;
}
