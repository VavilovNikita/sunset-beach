import { adminJsonInit, adminRequest, type AdminResult } from "@/lib/adminFetch";
import type { SiteMinderRoomTypeMapping } from "@/lib/types";

const PATH = "/integrations/siteminder/room-type-mappings";

export function addSiteMinderRoomName(siteMinderRoomType: string, roomId: string): Promise<AdminResult<SiteMinderRoomTypeMapping>> {
  return adminRequest(PATH, adminJsonInit("POST", { siteMinderRoomType, roomId }), "Could not add the name.");
}

export function changeSiteMinderRoomName(m: SiteMinderRoomTypeMapping, roomId: string): Promise<AdminResult<SiteMinderRoomTypeMapping>> {
  return adminRequest(`${PATH}/${m.id}`, adminJsonInit("PUT", { siteMinderRoomType: m.siteMinderRoomType, roomId }), "Could not save the change.");
}
