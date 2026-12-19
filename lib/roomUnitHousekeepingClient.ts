// Shared client-side call for PATCH /room-units/{id}/housekeeping — CASHIER+, a deliberately
// lower bar than the rest of /room-units (MANAGER+), since front desk is who actually flips
// this day to day. Independent of RoomUnitManager's label/isActive edit (MANAGER+) and of
// RoomUnitBlock (which pulls a unit off sale for a written reason, not a cleaning state).
import { adminRequest, type AdminResult } from "@/lib/adminFetch";
import type { HousekeepingStatus, RoomUnit } from "@/lib/types";

export async function updateRoomUnitHousekeeping(roomUnitId: string, housekeepingStatus: HousekeepingStatus): Promise<AdminResult<RoomUnit>> {
  return adminRequest<RoomUnit>(
    `/room-units/${roomUnitId}/housekeeping`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ housekeepingStatus }) },
    "Could not update the room's cleaning status."
  );
}
