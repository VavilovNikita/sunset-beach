// Pure occupancy and date maths for the booking calendar grid (components/admin/BookingCalendarGrid.tsx), next to
// calendarLayout.ts and calendarDrop.ts. No React, no DOM: pointer handling, refs and state stay in the component.

import { addDaysUTC, dateOnlyUTC, toDateKey } from "@/lib/bookings";
import type { CalendarBooking } from "@/lib/types";
import type { MergedBlockSegment } from "@/lib/calendarLayout";

const DAY_MS = 86_400_000;

// Whole days from `from` to `to` (negative when `to` is earlier). Dates are UTC midnights.
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

type OccupyingBooking = Pick<CalendarBooking, "roomUnitId" | "checkIn" | "checkOut" | "overstayUntil" | "waitingForRoomNight">;

// Every date a unit is occupied (booking or block): unit id -> set of "YYYY-MM-DD" keys.
export function buildOccupiedByUnit(
  bookings: OccupyingBooking[],
  blocksByUnit: Map<string, MergedBlockSegment[]>
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const mark = (roomUnitId: string, from: Date, toExclusive: Date) => {
    const set = map.get(roomUnitId) ?? new Set<string>();
    for (let d = from; d.getTime() < toExclusive.getTime(); d = addDaysUTC(d, 1)) set.add(toDateKey(d));
    map.set(roomUnitId, set);
  };
  for (const b of bookings) {
    if (b.roomUnitId) mark(b.roomUnitId, dateOnlyUTC(b.checkIn), dateOnlyUTC(b.checkOut));
    // A guest still checked in past checkOut holds the room through tonight (the backend's
    // OverstayRule) - those nights aren't free to drag a new stay across either.
    if (b.roomUnitId && b.overstayUntil) mark(b.roomUnitId, dateOnlyUTC(b.checkOut), dateOnlyUTC(b.overstayUntil));
    // Nor is tonight in a room whose guest is waiting for a new one.
    if (b.roomUnitId && b.waitingForRoomNight) {
      mark(b.roomUnitId, dateOnlyUTC(b.waitingForRoomNight), addDaysUTC(dateOnlyUTC(b.waitingForRoomNight), 1));
    }
  }
  for (const segments of blocksByUnit.values()) {
    for (const seg of segments) mark(seg.roomUnitId, seg.fromDate, addDaysUTC(seg.toDate, 1));
  }
  return map;
}

// Walks day by day from `start` toward `hovered`, stopping at the last still-free night. The final, authoritative
// availability check is still the server's at confirm time; this only keeps a drag from looking like it spans an
// obviously occupied night.
export function clampSelectionEnd(isFree: (date: Date) => boolean, start: Date, hovered: Date): Date {
  const dir = hovered.getTime() >= start.getTime() ? 1 : -1;
  let cursor = start;
  let result = start;
  while (true) {
    const next = addDaysUTC(cursor, dir);
    if (dir > 0 ? next.getTime() > hovered.getTime() : next.getTime() < hovered.getTime()) break;
    if (!isFree(next)) break;
    result = next;
    cursor = next;
  }
  return result;
}

// The bookings of one room type that render in a unit's row. A booking being moved renders only in its drag-target row;
// matched by segmentId, not bookingId - a relocated booking's other segments stay in their own rows while only this one
// bar follows the drag. With no move in progress this is the row as saved.
export function bookingsInRow<B extends { roomUnitId?: string | null; segmentId?: string }>(
  ofRoomType: B[],
  roomUnitId: string,
  moving: { segmentId: string; roomUnitId: string } | null
): B[] {
  return ofRoomType.filter((b) => {
    if (moving && moving.segmentId === b.segmentId) return moving.roomUnitId === roomUnitId;
    return (b.roomUnitId ?? "") === roomUnitId;
  });
}
