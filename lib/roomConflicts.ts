// Today's room conflicts (TodayBoard.roomConflicts): the server writes the line and names the booking to open; the
// screen only decides where on that booking the link lands.
import type { RoomConflict } from "@/lib/types";

export function roomConflictHref(conflict: Pick<RoomConflict, "kind" | "bookingId">): string {
  const page = `/admin/bookings/${conflict.bookingId}`;
  // A move with no room picked: straight to the picker.
  return conflict.kind === "MOVE_WITHOUT_ROOM" ? `${page}#choose-room` : page;
}
