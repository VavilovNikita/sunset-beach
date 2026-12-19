// Shared client-side call for PATCH /tables/positions - mirrors
// lib/propertyMapClient.ts's saveRoomUnitPositions exactly (batch, all-or-nothing).
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { Table, TablePositionInput } from "@/lib/posTypes";

export async function saveTablePositions(inputs: TablePositionInput[]): Promise<AdminResult<Table[]>> {
  return adminRequest<Table[]>("/tables/positions", adminJsonInit("PATCH", inputs), "Could not save table positions.");
}
