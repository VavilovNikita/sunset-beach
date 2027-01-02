import SubpageBackLink from "@/components/admin/SubpageBackLink";
import { notFound } from "next/navigation";
import { backendJson } from "@/lib/backendServer";
import { BackendError } from "@/lib/backend";
import { hasRoleAtLeast, requireRoleAtLeast } from "@/lib/rbac";
import GuestCard from "@/components/admin/GuestCard";
import type { GuestDetail } from "@/lib/types";
import { recordTitle } from "@/lib/pageTitle";
import type { Guest } from "@/lib/types";

export async function generateMetadata(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return recordTitle<Guest>(`/guests/${id}`, (g) => `Guest - ${g.name}`, "Guest");
}

export default async function AdminGuestDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  // GET /guests/{id} is CASHIER+ on the backend — guard the whole page rather than let a WAITER's
  // fetch below throw an uncaught 403.
  const user = await requireRoleAtLeast("CASHIER");

  let guest: GuestDetail;
  try {
    guest = await backendJson<GuestDetail>(`/guests/${params.id}`, { auth: true });
  } catch (e) {
    if (e instanceof BackendError && e.status === 404) notFound();
    throw e;
  }

  return (
    <div>
      <SubpageBackLink href="/admin/guests" label="Guests" />
      <p className="eyebrow text-sea mb-2">Guest</p>
      <h1 className="font-display italic text-3xl mb-8">{guest.name}</h1>
      <GuestCard guest={guest} canMerge={hasRoleAtLeast(user.role, "MANAGER")} />
    </div>
  );
}
