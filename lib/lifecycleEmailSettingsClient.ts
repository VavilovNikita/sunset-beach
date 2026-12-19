// PUT /settings/lifecycle-emails (ADMIN only) through adminRequest - the page reads the current
// settings server-side (backendJson), so only the save needs a client call.
import { adminRequest, adminJsonInit, type AdminResult } from "@/lib/adminFetch";
import type { LifecycleEmailSettings, LifecycleEmailSettingsUpdateInput } from "@/lib/types";

export async function saveLifecycleEmailSettings(input: LifecycleEmailSettingsUpdateInput): Promise<AdminResult<LifecycleEmailSettings>> {
  return adminRequest<LifecycleEmailSettings>(
    "/settings/lifecycle-emails",
    adminJsonInit("PUT", input),
    "Could not save the email settings.",
  );
}
