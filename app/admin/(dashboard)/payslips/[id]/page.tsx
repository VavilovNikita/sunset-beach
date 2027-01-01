import { notFound } from "next/navigation";
import { BackendError } from "@/lib/backend";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction } from "@/lib/rbac";
import PayslipEditor from "@/components/admin/PayslipEditor";
import { isPrefillSource } from "@/lib/payslipProfiles";
import type { Payslip, PayslipSummary } from "@/lib/types";

export const metadata = { title: "Payslip" };

// One slip: the editor for a draft, a read-only view with Void / Correct for an issued one. ADMIN or the HR function.
export default async function PayslipPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ prefilled?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  await requireRoleAtLeastOrFunction("ADMIN", "HR");
  let slip: Payslip;
  try {
    slip = await backendJson<Payslip>(`/payslips/${encodeURIComponent(params.id)}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }
  // The employee's other slips, newest first - secondary, so a failure leaves the list out (null) and says so.
  const history = await backendJsonOrDefault<PayslipSummary[] | null>(`/payslips?employeeUserId=${encodeURIComponent(slip.employeeUserId)}`, null, { auth: true });

  return (
    <div className="max-w-5xl">
      <PayslipEditor initial={slip} history={history} prefilledFrom={isPrefillSource(searchParams.prefilled) ? searchParams.prefilled : null} />
    </div>
  );
}
