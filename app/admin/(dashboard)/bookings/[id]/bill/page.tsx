import { notFound } from "next/navigation";
import StayBillPrintView from "@/components/admin/StayBillPrintView";
import type { StayBillData } from "@/components/admin/StayBillSheet";
import { BackendError } from "@/lib/backend";
import { backendJson } from "@/lib/backendServer";
import { formatTimestampDate } from "@/lib/formatDate";
import type { BookingPosOrder, Folio, FolioPayment } from "@/lib/posTypes";
import { requireRoleAtLeast } from "@/lib/rbac";
import type { Booking } from "@/lib/types";

export const metadata = { title: "Bill for a stay" };

// The bill of the whole stay, for the guest. CASHIER+, like the folio it is read from. All four reads or nothing: a
// missing list would print a bill whose lines do not make its total.
export default async function StayBillPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await requireRoleAtLeast("CASHIER");
  const path = `/bookings/${encodeURIComponent(params.id)}`;

  let data: StayBillData | null = null;
  let error: string | undefined;
  try {
    const [booking, folio, orders, payments] = await Promise.all([
      backendJson<Booking>(path, { auth: true }),
      backendJson<Folio>(`${path}/folio`, { auth: true }),
      backendJson<BookingPosOrder[]>(`${path}/pos-orders`, { auth: true }),
      backendJson<FolioPayment[]>(`${path}/folio-payments`, { auth: true }),
    ]);
    data = { booking, folio, orders, payments };
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    error = e instanceof Error ? e.message : "the server did not answer.";
  }

  return (
    <StayBillPrintView
      data={data}
      error={error}
      backHref={`/admin/bookings/${params.id}`}
      printedOn={formatTimestampDate(new Date().toISOString())}
    />
  );
}
