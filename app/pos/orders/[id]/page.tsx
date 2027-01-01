import { notFound } from "next/navigation";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { getSessionUser, hasRoleAtLeast } from "@/lib/rbac";
import { tableTitle, ticketTitle } from "@/lib/posOrders";
import { orderBackLink } from "@/lib/posOrderBack";
import { staffName } from "@/lib/staffName";
import LoadProblem from "@/components/LoadProblem";
import OrderTicket from "@/components/OrderTicket";
import type { Order, MenuItem, Table } from "@/lib/posTypes";
import { orderNumberLabel } from "@/lib/posOrders";
import { recordTitle } from "@/lib/pageTitle";

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return recordTitle<Order>(`/orders/${id}`, (o) => `Order ${orderNumberLabel(o)}`, "Order");
}

export default async function PosOrderPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ category?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  let order: Order;
  try {
    order = await backendJson<Order>(`/orders/${params.id}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }

  // Neither fetch below is load-bearing for the order itself (see the admin OrderTicket page's
  // identical comment) — a transient failure on either shouldn't turn an otherwise-fine order
  // into a hard error.
  const [user, menu, tables] = await Promise.all([
    getSessionUser(),
    backendJsonOrDefault<MenuItem[] | null>("/menu", null, { auth: true }),
    backendJsonOrDefault<Table[] | null>("/tables", null, { auth: true }),
  ]);
  const canManagePayments = !!user && hasRoleAtLeast(user.role, "CASHIER");
  const canVoidSentItems = !!user && hasRoleAtLeast(user.role, "MANAGER");
  const table = order.tableId ? (tables?.find((t) => t.id === order.tableId) ?? null) : null;

  return (
    <div>
      <div className="px-4 pt-4">
        <h1 className="font-display italic text-2xl">
          {/* The number is on the ticket's own "Order #N ref …" line just below - same as the till. */}
          {table ? tableTitle(table.label) : ticketTitle(order)}
        </h1>
      </div>
      <div className="p-4">
        <LoadProblem what={[order.tableId !== null && tables === null && "the table’s name"]} hint="The ticket is still for that table." />
        <OrderTicket
          initialOrder={order}
          initialMenuCategory={searchParams.category ?? null}
          menu={menu}
          tableZone={table?.zone ?? null}
          canManagePayments={canManagePayments}
          canVoidSentItems={canVoidSentItems}
          basePath="/pos"
          back={orderBackLink("/pos", order, table?.zone ?? null)}
          // The phone's "will be recorded as" check before money moves, a void or a cancellation
          // (PosAttributedConfirm.tsx). The /pos layout requires a session, so `user` is non-null
          // in practice - the fallbacks only satisfy the type.
          actor={{ name: staffName(user?.name, user?.email), role: user?.role ?? "WAITER" }}
        />
      </div>
    </div>
  );
}
