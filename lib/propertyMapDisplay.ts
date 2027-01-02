// The property map's state-priority rule, as a pure function so it's testable without rendering
// anything - see propertyMapDisplay.test.ts for every combination from the spec.
//
// Two independent visual channels, deliberately not one:
//
// 1. Base fill (dominant, always-visible signal - what must read instantly, without labels).
//    Checked top to bottom, first match wins:
//      - inactive  : RoomUnit.isActive=false - permanently out of service, gone from the picture.
//      - occupied  : a guest is checked in right now - wins over a same-day block (rare overlap:
//                    a block was scheduled before this guest checked out) because a real person
//                    in the room matters more moment-to-moment than a maintenance schedule; the
//                    block still surfaces as a badge so staff aren't blindsided at checkout.
//      - blocked   : a RoomUnitBlock covers today (temporary - reuses RoomUnitBlocksPanel's own
//                    "coral = blocked" legend).
//      - held      : nobody is in the room, yet a booking has it tonight (a guest who never arrived, a
//                    no-show, a stay left early and not shortened). The server would refuse to sell it,
//                    so it must not look like "vacant".
//      - vacant    : the one state that must pop - "ready to sell right now" (reuses the existing
//                    "sea = available" convention from the booking calendar).
//
// 2. Badges (stack on top of the fill, independent facts). Priority when only one fits on a
//    small tile: maintenance-alert > overdue > an arrival waiting for the room > debt > dirty > today's
//    arrival/departure timing > "also blocked" flag on an occupied room. maintenance-alert ranks first, above even money: it means
//    a task is still open AND its linked block has already lapsed, so this room is silently back
//    on sale while genuinely broken - a guest-facing failure in progress, not a billing nuance.
//    overdue (a guest still checked in after their checkOut date - the backend's OverstayRule)
//    comes next: the room is held by someone nobody has dealt with, and the desk needs to either
//    check them out or extend the stay. Then debt (same caution as the folio-payment fix), then the operational blocker (can't turn
//    the room over), then pure timing information, then the rare overlap case last. The tile only
//    ever shows the top of this list; a click always shows everything.
import type { PropertyMapUnit } from "@/lib/types";

export type UnitFill = "inactive" | "occupied" | "blocked" | "held" | "vacant";

export type UnitBadge =
  | "maintenance-alert"
  | "overdue"
  | "arrival-waiting"
  | "debt"
  | "dirty"
  | "departing-today"
  | "arriving-today"
  | "blocked-while-occupied";

type UnitDisplay = {
  fill: UnitFill;
  // Priority order, most important first - badges[0] is what a space-constrained tile shows.
  badges: UnitBadge[];
};

export function resolveUnitDisplay(unit: PropertyMapUnit, today: string): UnitDisplay {
  const isOccupied = unit.currentBooking !== null && unit.currentBooking.occupancyStatus === "CHECKED_IN";
  const isArrivingToday = unit.currentBooking !== null && unit.currentBooking.occupancyStatus === "EXPECTED";

  if (!unit.isActive) {
    // Permanently out of service - gone from the picture entirely. A block/debt/dirty flag on a
    // room that isn't part of current operations would read as "still relevant" when it isn't;
    // none of that surfaces here (it's still visible in RoomUnitManager/RoomUnitBlocksPanel,
    // just not on this glanceable screen).
    return { fill: "inactive", badges: [] };
  }

  const fill: UnitFill = isOccupied ? "occupied" : unit.activeBlock !== null ? "blocked" : unit.heldTonight ? "held" : "vacant";

  const badges: UnitBadge[] = [];
  if (unit.openMaintenanceTask !== null && unit.openMaintenanceTask.blockExpired) {
    badges.push("maintenance-alert");
  }
  // Of two guests in one room the tile stands for the one moved in; the overstay may be the other's (roomStillHeld).
  if (
    isOccupied &&
    unit.currentBooking !== null &&
    ((unit.currentBooking.overdueDays ?? 0) > 0 || unit.currentBooking.roomStillHeld?.state === "PAST_CHECK_OUT")
  ) {
    badges.push("overdue");
  }
  // A guest arriving today into a room somebody is still checked into: check-in will be refused.
  if (isOccupied && unit.waitingArrival) {
    badges.push("arrival-waiting");
  }
  if (isOccupied && unit.currentBooking !== null && Number(unit.currentBooking.outstandingBalance) > 0) {
    badges.push("debt");
  }
  if (unit.housekeepingStatus === "DIRTY") {
    badges.push("dirty");
  }
  if (isOccupied && unit.currentBooking !== null && unit.currentBooking.checkOut === today) {
    badges.push("departing-today");
  }
  if (isArrivingToday) {
    badges.push("arriving-today");
  }
  if (isOccupied && unit.activeBlock !== null) {
    badges.push("blocked-while-occupied");
  }

  return { fill, badges };
}
