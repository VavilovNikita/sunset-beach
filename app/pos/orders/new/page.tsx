import { backendJsonOrDefault } from "@/lib/backendServer";
import { getSessionUser, hasRoleAtLeast } from "@/lib/rbac";
import { parseDraftTarget } from "@/lib/posDraftOrder";
import { tableTitle } from "@/lib/posOrders";
import { orderBackLink } from "@/lib/posOrderBack";
import { staffName } from "@/lib/staffName";
import LoadProblem from "@/components/LoadProblem";
import OrderTicket from "@/components/OrderTicket";
import type { MenuItem, Table } from "@/lib/posTypes";

export const metadata = { title: "New order" };

// A ticket that doesn't exist yet - see lib/posDraftOrder.ts and the admin twin at
// app/admin/(dashboard)/pos/orders/new/page.tsx. Nothing is written until the first item is tapped.
export default async function PosNewOrderPage(props: { searchParams: Promise<{ tableId?: string; guestName?: string }> }) {
  const searchParams = await props.searchParams;
  const draft = parseDraftTarget(searchParams);
  const [user, menu, tables] = await Promise.all([
    getSessionUser(),
    backendJsonOrDefault<MenuItem[] | null>("/menu", null, { auth: true }),
    backendJsonOrDefault<Table[] | null>("/tables", null, { auth: true }),
  ]);
  const canManagePayments = !!user && hasRoleAtLeast(user.role, "CASHIER");
  const table = draft.tableId ? (tables?.find((t) => t.id === draft.tableId) ?? null) : null;

  return (
    <div>
      <div className="px-4 pt-4">
        <h1 className="font-display italic text-2xl">{table ? tableTitle(table.label) : (draft.guestName ?? "New ticket")}</h1>
      </div>
      <div className="p-4">
        <LoadProblem what={[draft.tableId !== null && tables === null && "the table’s name"]} hint="The ticket is still for that table." />
        <OrderTicket
          initialOrder={null}
          draft={draft}
          menu={menu}
          tableZone={table?.zone ?? null}
          tableLabel={table?.label ?? null}
          canManagePayments={canManagePayments}
          canVoidSentItems={false}
          basePath="/pos"
          back={orderBackLink("/pos", { spaAppointmentId: null, createdAt: new Date().toISOString() }, table?.zone ?? null)}
          actor={{ name: staffName(user?.name, user?.email), role: user?.role ?? "WAITER" }}
        />
      </div>
    </div>
  );
}
