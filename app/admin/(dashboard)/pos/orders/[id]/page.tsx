import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { backendJson, backendJsonOrDefault } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { requireRoleAtLeast, hasRoleAtLeast } from "@/lib/rbac";
import { orderNumberLabel, orderRefLabel, tableTitle, ticketTitle } from "@/lib/posOrders";
import { isSpaOrder, orderBackLink } from "@/lib/posOrderBack";
import { SPA_MENU_TAB } from "@/lib/posMenu";
import { SPA_SECTION } from "@/lib/adminNav";
import LoadProblem from "@/components/LoadProblem";
import OrderTicket from "@/components/OrderTicket";
import type { Order, MenuItem, Table } from "@/lib/posTypes";
import { recordTitle } from "@/lib/pageTitle";

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return recordTitle<Order>(`/orders/${id}`, (o) => `Order ${orderNumberLabel(o)}`, "Order");
}

export default async function OrderTicketPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ category?: string; section?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  // GET /orders/{id} itself is WAITER+ (no ownership boundary - the whole floor sees every
  // table), but POST /orders/{id}/close is CASHIER+ on the backend - computed here, at the page,
  // and passed down as a real prop, the same way the /pos page does it. The component
  // hiding its own payment buttons isn't enough on its own: a WAITER who reaches this page
  // (nothing above blocks them - see AdminDashboardLayout) must never see a Cash/Card/Room button
  // that only fails once clicked.
  const user = await requireRoleAtLeast("WAITER");
  const canManagePayments = hasRoleAtLeast(user.role, "CASHIER");
  // POST .../items/{itemId}/void is MANAGER+ - same reasoning as canManagePayments above.
  const canVoidSentItems = hasRoleAtLeast(user.role, "MANAGER");

  let order: Order;
  try {
    order = await backendJson<Order>(`/orders/${params.id}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }

  // Order only carries tableId, not a denormalized table. There's no
  // GET /tables/{id} on the backend — only GET /tables (list), PATCH and
  // DELETE by id — so the label is resolved by fetching the list and
  // finding the match client-side. Tables are a few dozen at most, not
  // worth avoiding.
  //
  // Neither fetch is load-bearing for the order itself — OrderTicket already
  // falls back to "Unknown item" for an item missing from `menu` and
  // its menu picker already handles an empty menu, while a missing `table`
  // just falls through to the guestName/Ticket# header below. A transient
  // failure on either shouldn't turn an otherwise-fine order into a 500.
  const [menu, tables] = await Promise.all([
    backendJsonOrDefault<MenuItem[] | null>("/menu", null, { auth: true }),
    backendJsonOrDefault<Table[] | null>("/tables", null, { auth: true }),
  ]);
  const table = order.tableId ? tables?.find((t) => t.id === order.tableId) ?? null : null;
  const tableZone = table?.zone ?? null;
  // A spa ticket is reached from the spa schedule (billing an appointment), not the restaurant
  // floor - its header and way back say so.
  const spa = isSpaOrder(order, tableZone);
  const back = orderBackLink("/admin/pos", order, tableZone);

  // Billing a treatment is spa work: the sidebar stays on Spa (it can only read the URL, so the
  // section rides along as a query parameter - see lib/adminNav.ts#navPathname) and the picker
  // opens on the Spa tab instead of the first restaurant category. Reached any other way (the
  // orders list, a pasted link), the same URL is simply completed once.
  if (spa && searchParams.section !== SPA_SECTION) {
    const query = new URLSearchParams({ section: SPA_SECTION, category: searchParams.category ?? SPA_MENU_TAB });
    redirect(`/admin/pos/orders/${order.id}?${query.toString()}`);
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <p className="eyebrow text-sea mb-2">{spa ? "Spa" : "Restaurant"}</p>
        {spa && (
          <Link href={back.href} className="text-sm text-sea hover:text-coral transition-colors underline underline-offset-4">
            {back.label}
          </Link>
        )}
      </div>
      <h1 className="font-display italic text-3xl">{table ? tableTitle(table.label) : ticketTitle(order)}</h1>
      <p className="text-sm text-cream/50 mb-8">
        Order {orderNumberLabel(order)} <span className="font-mono text-xs text-cream/40">ref {orderRefLabel(order)}</span>
      </p>

      {/* actor={null}: the till has no "will be recorded as" step - see PosAttributedConfirm.tsx. */}
      <LoadProblem what={[order.tableId !== null && tables === null && "the table’s name"]} hint="The ticket is still for that table." />
      <OrderTicket
        initialOrder={order}
        initialMenuCategory={searchParams.category ?? (spa ? SPA_MENU_TAB : null)}
        menu={menu}
        tableZone={tableZone}
        canManagePayments={canManagePayments}
        canVoidSentItems={canVoidSentItems}
        basePath="/admin/pos"
        actor={null}
        back={back}
      />
    </div>
  );
}
