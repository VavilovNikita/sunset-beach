"use client";

import { useEffect, useRef, useState } from "react";
import { EXTEND_STAY_EVENT, EXTEND_STAY_HASH, extendedCheckOut } from "@/lib/extendStay";
import { listenForMoveFirst } from "@/lib/moveFirst";
import { currentSegment } from "@/lib/bookingRooms";
import { useRouter } from "next/navigation";
import { dateOnlyUTC, toDateKey } from "@/lib/bookings";
import { BookingScheduleEditor, RoomUnitAssignmentEditor } from "@/components/admin/BookingScheduleEditor";
import type { Booking, RoomUnit } from "@/lib/types";
import { formatDateRange } from "@/lib/formatDate";
import { stayOverNote } from "@/lib/stayChange";

// The booking calendar grid's drag/resize/move interactions are pointer-only - this form is the
// keyboard-and-screen-reader-reachable way to do the exact same thing, on the booking detail
// page. The dates editor and (single-segment) room-unit editor below are BookingScheduleEditor/
// RoomUnitAssignmentEditor - the same components the booking calendar's side panel
// (BookingCardPanel.tsx) uses, not a second implementation of the same logic. That used to be two
// separate forms: this one predated booking segments/relocation entirely, so it let a relocated
// booking submit an ambiguous both-dates-and-room change and only found out it was rejected after
// the round trip, where the panel's version already disabled the field that couldn't move and
// explained why up front. Sharing one component means there's exactly one place that has to know
// about relocation, not two that can drift again the way they already had once.
export default function BookingScheduleForm({
  booking,
  units,
  canEdit,
  canManage,
}: {
  booking: Booking;
  /** Active units of the room type of today's segment - empty whenever canEdit is false. */
  units: RoomUnit[];
  /** PATCH /bookings/{id}/schedule and both room-unit writes are CASHIER+. */
  canEdit: boolean;
  /** MANAGER+: may move the arrival to a past date. */
  canManage: boolean;
}) {
  const router = useRouter();
  // The server refuses a change of dates or room on a stay that is over (409): no button that can only fail.
  const stayOver = stayOverNote(booking);
  const canEditDates = canEdit && stayOver === null;
  const [editing, setEditing] = useState(false);
  // "Extend the stay" (the overstay notice, or the Today board's link with #extend-stay) opens the form at once with
  // the departure set to tomorrow; a plain "Change" opens it as it always did.
  const [suggestedCheckOut, setSuggestedCheckOut] = useState<string | null>(null);

  useEffect(() => {
    function open() {
      if (!canEditDates) return;
      setSuggestedCheckOut(extendedCheckOut(new Date()));
      setEditing(true);
    }
    if (window.location.hash === `#${EXTEND_STAY_HASH}`) {
      open();
      document.getElementById("stay-dates")?.scrollIntoView({ block: "start" });
    }
    window.addEventListener(EXTEND_STAY_EVENT, open);
    return () => window.removeEventListener(EXTEND_STAY_EVENT, open);
  }, [canEditDates]);
  const segments = booking.segments;
  const multiSegment = segments.length > 1;
  // The room the "Room unit" field changes: the sole segment's, or today's of a relocated stay (the server's answer).
  const unitSegment = currentSegment(booking) ?? segments[segments.length - 1];
  const roomUnitField = useRef<HTMLDivElement>(null);

  // The "Change the room unit" link (a cashier who cannot relocate a guest past or at check-out): opens this form at
  // that field - lib/moveFirst.ts.
  const [roomUnitWanted, setRoomUnitWanted] = useState(false);

  useEffect(() => {
    if (!canEditDates) return;
    return listenForMoveFirst(booking.id, "room-unit", () => {
      setEditing(true);
      setRoomUnitWanted(true);
    });
  }, [canEditDates, booking.id]);

  // Once the field is on screen (arriving on the page it is not yet): bring it into view with the picker focused.
  useEffect(() => {
    const field = roomUnitField.current;
    if (!roomUnitWanted || !field) return;
    field.scrollIntoView({ behavior: "smooth", block: "center" });
    field.querySelector("select")?.focus({ preventScroll: true });
    setRoomUnitWanted(false);
  }, [roomUnitWanted, editing]);

  function handleSaved() {
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="bg-ink2/40 border border-cream/10 rounded-xl p-5">
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="eyebrow text-cream/60">Dates &amp; room</p>
        {canEditDates && !editing && (
          <button
            type="button"
            onClick={() => {
              setSuggestedCheckOut(null);
              setEditing(true);
            }}
            className="text-sm text-sea hover:text-coral transition-colors shrink-0"
          >
            Change
          </button>
        )}
      </div>

      {!editing ? (
        <div className="space-y-1 text-sm">
          {multiSegment ? (
            // A relocated booking's overall checkIn/checkOut alone would hide that it ever moved
            // rooms mid-stay - list every segment so this summary can't look like a plain,
            // never-relocated stay when it isn't one.
            <div className="space-y-1.5">
              {segments.map((segment) => (
                <p key={segment.id} className="text-cream">
                  {formatDateRange(segment.checkIn, segment.checkOut)} —{" "}
                  <span className="font-display italic">{segment.roomUnit?.label ?? "unassigned"}</span>
                </p>
              ))}
            </div>
          ) : (
            <>
              <p className="text-cream">
                {formatDateRange(booking.checkIn, booking.checkOut)}
              </p>
              {booking.roomUnit ? (
                <p className="text-cream/70">
                  Room <span className="font-display italic">{booking.roomUnit.label}</span>
                </p>
              ) : (
                <p className="text-amber-400">Not assigned yet</p>
              )}
            </>
          )}
          {!canEdit && <p className="text-xs text-cream/40 mt-2">Changing dates/room requires a cashier account or above.</p>}
          {canEdit && stayOver && <p className="text-xs text-cream/40 mt-2">{stayOver}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <BookingScheduleEditor booking={booking} onSaved={handleSaved} mayBackdate={canManage} suggestedCheckOut={suggestedCheckOut} />

          {/* A room change without a date change: its own operation, see RoomUnitAssignmentEditor. Earlier or later
              parts of a relocated stay are changed on the booking calendar. */}
          <div ref={roomUnitField}>
            <RoomUnitAssignmentEditor
              booking={booking}
              roomUnits={units}
              segmentId={multiSegment ? unitSegment.id : undefined}
              onSaved={handleSaved}
            />
          </div>

          <button
            type="button"
            onClick={() => setEditing(false)}
            className="text-sm text-cream/50 hover:text-cream transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
