import { backendJsonOrDefault } from "@/lib/backendServer";
import { requireRoleAtLeast, hasRoleAtLeast } from "@/lib/rbac";
import { parseDraftTarget } from "@/lib/posDraftOrder";
import { tableTitle } from "@/lib/posOrders";
import { orderBackLink } from "@/lib/posOrderBack";
import LoadProblem from "@/components/LoadProblem";
import OrderTicket from "@/components/OrderTicket";
import type { MenuItem, Table } from "@/lib/posTypes";

export const metadata = { title: "New order" };

// A ticket that doesn't exist yet (lib/posDraftOrder.ts): opened from a free table or "New
// ticket", it writes nothing until the first item is added - then OrderTicket creates the order
// with that line and replaces this URL with /admin/pos/orders/{id}. Same role handling as the
// [id] page next to it.
export default async function NewOrderTicketPage(props: { searchParams: Promise<{ tableId?: string; guestName?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireRoleAtLeast("WAITER");
  const canManagePayments = hasRoleAtLeast(user.role, "CASHIER");
  const draft = parseDraftTarget(searchParams);

  const [menu, tables] = await Promise.all([
    backendJsonOrDefault<MenuItem[] | null>("/menu", null, { auth: true }),
    backendJsonOrDefault<Table[] | null>("/tables", null, { auth: true }),
  ]);
  const table = draft.tableId ? tables?.find((t) => t.id === draft.tableId) ?? null : null;

  return (
    <div>
      <p className="eyebrow text-sea mb-2">Restaurant</p>
      <h1 className="font-display italic text-3xl mb-8">{table ? tableTitle(table.label) : draft.guestName ?? "New ticket"}</h1>

      <LoadProblem what={[draft.tableId !== null && tables === null && "the table’s name"]} hint="The ticket is still for that table." />
      <OrderTicket
        initialOrder={null}
        draft={draft}
        menu={menu}
        tableZone={table?.zone ?? null}
        tableLabel={table?.label ?? null}
        canManagePayments={canManagePayments}
        canVoidSentItems={false}
        basePath="/admin/pos"
        back={orderBackLink("/admin/pos", { spaAppointmentId: null, createdAt: new Date().toISOString() }, table?.zone ?? null)}
        actor={null}
      />
    </div>
  );
}
