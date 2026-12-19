// POST /night-audit/close (CASHIER+) through adminRequest - the page reads the checklist
// server-side (backendJson), so only closing needs a client call.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { NightAuditCloseInput, NightAuditClosure } from "@/lib/types";

export async function closeNightAudit(input: NightAuditCloseInput): Promise<AdminResult<NightAuditClosure>> {
  return adminRequest<NightAuditClosure>("/night-audit/close", adminJsonInit("POST", input), "Could not close the day.");
}
