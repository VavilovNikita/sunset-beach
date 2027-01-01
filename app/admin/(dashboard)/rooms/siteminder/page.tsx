import SiteMinderRoomNames from "@/components/admin/SiteMinderRoomNames";
import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeast } from "@/lib/rbac";
import type { Room, SiteMinderRoomTypeMapping } from "@/lib/types";

export const metadata = { title: "SiteMinder names" };

export default async function SiteMinderRoomNamesPage() {
  // The mappings are MANAGER+ on the backend, reads included.
  await requireRoleAtLeast("MANAGER");
  const [mappings, rooms] = await Promise.all([
    backendJson<SiteMinderRoomTypeMapping[]>("/integrations/siteminder/room-type-mappings", { auth: true }),
    backendJson<Room[]>("/rooms", { auth: true }),
  ]);

  return (
    <div className="max-w-3xl">
      <p className="eyebrow text-sea mb-2">Rooms</p>
      <h1 className="font-display italic text-3xl">SiteMinder names</h1>
      <p className="text-sm text-cream/60 mt-3 mb-8">
        The nightly SiteMinder import finds a room type by its name here. After renaming a room type, add its old name below,
        or its reservations are refused. Add it within three days and the refused ones come in by themselves: the import
        looks three days back.
      </p>
      <SiteMinderRoomNames initialMappings={mappings} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} />
    </div>
  );
}
