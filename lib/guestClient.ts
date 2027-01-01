// Shared client-side calls for /guests. Mirrors lib/maintenanceTaskClient.ts's exact pattern —
// list (optional q filter via URLSearchParams), get-by-id, create, update, delete, all through
// adminRequest/adminJsonInit.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { Guest, GuestCreateInput, GuestUpdateInput } from "@/lib/types";

// q blank/omitted returns every guest, newest first — same "no query means everything" precedent
// as GET /bookings?guestName=.
export async function searchGuests(q?: string): Promise<AdminResult<Guest[]>> {
  const params = new URLSearchParams();
  if (q && q.trim()) params.set("q", q.trim());
  const query = params.toString();
  return adminRequest<Guest[]>(`/guests${query ? `?${query}` : ""}`, undefined, "Could not search guests.");
}

export async function createGuest(input: GuestCreateInput): Promise<AdminResult<Guest>> {
  return adminRequest<Guest>(`/guests`, adminJsonInit("POST", input), "Could not create this guest.");
}

export async function updateGuest(id: string, input: GuestUpdateInput): Promise<AdminResult<Guest>> {
  return adminRequest<Guest>(`/guests/${id}`, adminJsonInit("PATCH", input), "Could not update this guest.");
}

export async function deleteGuest(id: string): Promise<AdminResult<unknown>> {
  return adminRequest<unknown>(`/guests/${id}`, { method: "DELETE" }, "Could not delete this guest.");
}

// MANAGER+. Everything on the duplicate moves to `keepId` and the duplicate card is gone; answers the card kept.
export async function mergeGuests(keepId: string, duplicateGuestId: string): Promise<AdminResult<Guest>> {
  return adminRequest<Guest>(`/guests/${keepId}/merge`, adminJsonInit("POST", { duplicateGuestId }), "Could not merge these cards.");
}
