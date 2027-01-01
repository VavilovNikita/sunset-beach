import { notFound } from "next/navigation";
import { BackendError } from "@/lib/backend";
import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction } from "@/lib/rbac";
import PayslipPrintView from "@/components/admin/PayslipPrintView";
import { periodLabel } from "@/lib/payslips";
import type { Payslip } from "@/lib/types";

export const metadata = { title: "Print payslip" };

// One slip, printed again identically at any time: an issued or void slip is returned exactly as it was made.
// ADMIN or the HR function, like every payslip route; anyone else is sent away here as well as by the server.
export default async function PayslipPrintPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await requireRoleAtLeastOrFunction("ADMIN", "HR");
  let slip: Payslip;
  try {
    slip = await backendJson<Payslip>(`/payslips/${encodeURIComponent(params.id)}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }
  return <PayslipPrintView slips={[slip]} backHref={`/admin/payslips/${slip.id}`} heading={`${slip.employeeName} - ${periodLabel(slip.period)}`} />;
}
