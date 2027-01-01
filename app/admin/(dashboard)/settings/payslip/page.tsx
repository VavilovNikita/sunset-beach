import { backendJson } from "@/lib/backendServer";
import { requireAdminUser } from "@/lib/rbac";
import PayslipSettingsForm from "@/components/admin/PayslipSettingsForm";
import type { PayslipSettings } from "@/lib/types";

export const metadata = { title: "Payslip template" };

// ADMIN only, reads included - like every /settings route (the HR director edits amounts, never the template).
export default async function PayslipSettingsPage() {
  await requireAdminUser();
  const settings = await backendJson<PayslipSettings>("/settings/payslip", { auth: true });

  return (
    <div className="max-w-3xl">
      <div className="mb-8">
        <p className="eyebrow text-sea mb-2">Staff</p>
        <h1 className="font-display italic text-3xl">Payslip template</h1>
        <p className="text-sm text-cream/60 mt-3">
          The texts at the top of a payslip and the two lists of lines. A new payslip copies them; a payslip already made keeps its
          own lines, and a draft takes the company texts again when it is issued. HR edits amounts only - a line&rsquo;s name is changed here.
        </p>
      </div>
      <PayslipSettingsForm initial={settings} />
    </div>
  );
}
