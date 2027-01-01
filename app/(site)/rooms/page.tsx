import RoomsPageContent from "@/components/RoomsPageContent";
import { backendJson } from "@/lib/backendServer";
import type { Room } from "@/lib/types";

export const metadata = {
  title: "Rooms & Villas — The Sunset Beach Resort & Spa",
  description:
    "Sunset rooms, garden villas and beachfront villas at The Sunset Beach Resort & Spa in Taling Ngam, Koh Samui: photos, what each has and the price from.",
};

export default async function RoomsPage() {
  const rooms = await backendJson<Room[]>("/public/rooms");
  return <RoomsPageContent rooms={rooms} />;
}
