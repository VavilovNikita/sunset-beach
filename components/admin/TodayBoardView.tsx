"use client";

import NotesBadge from "@/components/admin/NotesBadge";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CheckInDialog from "@/components/admin/CheckInDialog";
import AssignSegmentRoom from "@/components/admin/AssignSegmentRoom";
import CheckOutDialog from "@/components/admin/CheckOutDialog";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import NoShowExplanation from "@/components/admin/NoShowExplanation";
import { checkInBooking, markBookingNoShow } from "@/lib/bookingOccupancyClient";
import GuestLinkEditor from "@/components/admin/GuestLinkEditor";
import { overstayText } from "@/lib/bookingStatusLabel";
import { overdueLabel } from "@/lib/overstay";
import { roomOccupantWarning } from "@/lib/roomOccupant";
import RoomStillHeldLine from "@/components/admin/RoomStillHeldLine";
import RoomConflictsBlock from "@/components/admin/RoomConflictsBlock";
import WebRequestsBlock from "@/components/admin/WebRequestsBlock";
import { currentRoomUnit, roomSegment } from "@/lib/bookingRooms";
import { applyCheckedIn, applyCheckedOut, applyNoShow, todayMoney } from "@/lib/todayBoard";
import type { CheckInResult, CheckOutResult, TodayBoard, TodayBoardEntry } from "@/lib/types";
import { formatDate } from "@/lib/formatDate";
import { compareLabels } from "@/lib/sortRooms";

// The front desk's daily working set - see openapi.yaml's TodayBoard description for exactly
// which booking lands in which of the three lists. Data comes down as server-rendered props
// (app/admin/(dashboard)/today/page.tsx).
//
// Anything worth reading is shown BEFORE the action, in the dialog that asks for it: a room that
// isn't clean (CheckInDialog), a balance still owed (CheckOutDialog). After an action the card
// moves at once - the board in state is updated from the response (lib/todayBoard.ts) - and
// router.refresh() then replaces it with the server's own board, so nothing here re-derives the
// server's grouping rules and a stale local guess is corrected within a request. Earlier the board
// held its refresh while a warning was on screen, so a checked-in guest sat in "Arriving" until
// someone pressed OK.
export default function TodayBoardView({ initialBoard }: { initialBoard: TodayBoard }) {
  const router = useRouter();
  const [board, setBoard] = useState(initialBoard);
  const [notice, setNotice] = useState<string | null>(null);

  // router.refresh() delivers a new initialBoard: it replaces whatever the actions guessed.
  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  function refresh() {
    router.refresh();
  }

  function handleCheckedIn(entry: TodayBoardEntry, result: CheckInResult, warnedBefore: boolean) {
    setBoard((b) => applyCheckedIn(b, entry, result.booking));
    // The dialog already told the desk about a dirty room; only an unexpected warning is news.
    setNotice(result.warning && !warnedBefore ? `${result.booking.guestName}: ${result.warning}` : null);
    refresh();
  }

  function handleCheckedOut(entry: TodayBoardEntry, _result: CheckOutResult) {
    setBoard((b) => applyCheckedOut(b, entry.booking.id));
    setNotice(null);
    refresh();
  }

  function handleNoShow(entry: TodayBoardEntry) {
    setBoard((b) => applyNoShow(b, entry.booking.id));
    setNotice(null);
    refresh();
  }

  // Each guest appears once. The API's departingToday also carries overdue guests and inHouse is
  // every CHECKED_IN guest, so taken as-is a departure showed twice, each with its own Check out.
  // "Departing today" is the departure date itself; an overdue guest is in the house (OverstayRule)
  // and sits under In-house, first, with the overdue flag on the row.
  const departing = board.departingToday.filter((e) => !e.overdueDays);
  const departingIds = new Set(departing.map((e) => e.booking.id));
  const inHouse = board.inHouse
    .filter((e) => !departingIds.has(e.booking.id))
    .sort((a, b) => (b.overdueDays ?? 0) - (a.overdueDays ?? 0) || compareLabels(currentRoomUnit(a.booking)?.label, currentRoomUnit(b.booking)?.label));

  const handlers = { onCheckedIn: handleCheckedIn, onCheckedOut: handleCheckedOut, onNoShow: handleNoShow, onChanged: refresh };

  return (
    <div className="space-y-10">
      {notice && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2" role="status">
          <p className="text-sm text-amber-400">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-auto shrink-0 text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
          >
            Dismiss
          </button>
        </div>
      )}
      <RoomConflictsBlock conflicts={board.roomConflicts ?? []} />
      <WebRequestsBlock requests={board.webRequests ?? []} />
      <Section title="Arriving today" entries={board.arrivingToday} action="checkin" empty="No arrivals today." {...handlers} />
      <Section title="Departing today" entries={departing} action="checkout" empty="No departures today." {...handlers} />
      <Section title="In-house" entries={inHouse} action="checkout" staying empty="No one else is checked in." {...handlers} />
    </div>
  );
}

type RowHandlers = {
  onCheckedIn: (entry: TodayBoardEntry, result: CheckInResult, warnedBefore: boolean) => void;
  onCheckedOut: (entry: TodayBoardEntry, result: CheckOutResult) => void;
  onNoShow: (entry: TodayBoardEntry) => void;
  onChanged: () => void;
};

function Section({
  title,
  entries,
  action,
  staying = false,
  empty,
  ...handlers
}: {
  title: string;
  entries: TodayBoardEntry[];
  action: "checkin" | "checkout";
  staying?: boolean;
  empty: string;
} & RowHandlers) {
  return (
    <div>
      <p className="eyebrow text-sea mb-3">
        {title} <span className="text-cream/40">({entries.length})</span>
      </p>
      {entries.length === 0 ? (
        <p className="text-sm text-cream/40">{empty}</p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <TodayRow key={entry.booking.id} entry={entry} action={action} staying={staying} {...handlers} />
          ))}
        </div>
      )}
    </div>
  );
}

function TodayRow({
  entry,
  action,
  staying,
  onCheckedIn,
  onCheckedOut,
  onNoShow,
  onChanged,
}: {
  entry: TodayBoardEntry;
  action: "checkin" | "checkout";
  // In the house and not due out today: says until when, and its Check out (an early departure) doesn't stand out.
  staying: boolean;
} & RowHandlers) {
  const { booking, outstandingBalance } = entry;
  const [busy, setBusy] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [markingNoShow, setMarkingNoShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The room the stay is in today: after a planned move that is not booking.roomUnit (the last segment's).
  const roomUnit = currentRoomUnit(booking);
  const roomTypeName = roomSegment(booking)?.room.name ?? booking.room.name;
  // The server's: a guest in the house whose new room isn't picked. They are shown in the room they are still in.
  const pending = entry.pendingRoomMove ?? null;
  // The server's: this guest was moved into a room an earlier guest has not left.
  const stillHeld = entry.roomStillHeld ?? null;
  const roomDirty = roomUnit?.housekeepingStatus === "DIRTY";
  // The server's: tonight has no room, so this arrival gets the picker for that part of the stay.
  const roomNeeded = action === "checkin" ? (booking.checkInRoomNeeded ?? null) : null;
  const needsRoom = roomNeeded !== null;
  const money = todayMoney(booking.owes, outstandingBalance);
  const overdue = overdueLabel(entry.overdueDays);
  const occupant = action === "checkin" ? (entry.roomOccupant ?? null) : null;
  const arrivalRoomLabel = roomUnit?.label ?? null;
  // The server's. Today's arrivals can't have ended; a board left open past that day can hold one.
  const checkInClosed = action === "checkin" ? (booking.checkInClosedReason ?? null) : null;

  // A clean, free room is checked in straight away; a dirty or occupied one asks first (CheckInDialog).
  async function handleCheckIn() {
    setError(null);
    if (roomDirty || occupant) {
      setCheckingIn(true);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await checkInBooking(booking.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      // A refusal means the board is behind (somebody checked into the room since): read it again.
      onChanged();
      return;
    }
    onCheckedIn(entry, result.data, false);
  }

  return (
    <div className="bg-ink2/40 border border-cream/10 rounded-xl p-4 flex items-center justify-between gap-4 flex-wrap">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Link href={`/admin/bookings/${booking.id}`} className="tap-target text-cream hover:text-coral transition-colors font-medium min-w-0 break-words">
            {booking.guestName}
          </Link>
          <NotesBadge notes={booking.notes} />
          <span className="text-xs text-cream/50 truncate">
            {roomTypeName}
            {roomUnit ? ` — ${roomUnit.label}` : ""}
            {(action === "checkin" || (staying && !overdue)) && ` · until ${formatDate(booking.checkOut)}`}
          </span>
        </div>
        <div className="flex items-center gap-3 flex-wrap mt-1 text-xs">
          {action === "checkin" && entry.dueYesterday && <span className="text-amber-400">{entry.dueYesterday}</span>}
          {overdue && (
            <span className="text-coral">
              {entry.overstayNights ? overstayText(entry.overstayNights, entry.overstayIncludesTonight === true) : "Overstaying"} — was due out{" "}
              {formatDate(booking.checkOut)}. Charged to the booking.{" "}
              <Link href={`/admin/bookings/${booking.id}#extend-stay`} className="tap-target underline underline-offset-2">
                Extend the stay
              </Link>{" "}
              or check out.
            </span>
          )}
          {pending && (
            <span className="text-amber-400">
              {pending.reason} ·{" "}
              <Link href={`/admin/bookings/${booking.id}#choose-room`} className="underline underline-offset-2">
                Choose the room
              </Link>
            </span>
          )}
          {stillHeld && <RoomStillHeldLine held={stillHeld} as="span" size="" />}
          {!roomUnit && !roomNeeded && !pending && <span className="text-amber-400">No room assigned</span>}
          {roomDirty && <span className="text-sand">Room not clean</span>}
          {money && <span className={money.owed ? "text-coral" : "text-cream/70"}>{money.text}</span>}
        </div>
        {occupant && (
          <p className={`mt-1 text-xs ${occupant.overdueDays > 0 ? "text-coral" : "text-amber-400"}`}>
            {roomOccupantWarning(occupant, arrivalRoomLabel)}{" "}
            <Link href={`/admin/bookings/${occupant.bookingId}`} className="underline underline-offset-2">
              Open their booking
            </Link>
          </p>
        )}
        {roomNeeded && (
          <div className="mt-2">
            <AssignSegmentRoom bookingId={booking.id} needed={roomNeeded} onAssigned={onChanged} />
          </div>
        )}
        {checkInClosed && (
          <p className="mt-1 text-xs text-amber-400">
            {checkInClosed}{" "}
            <Link href={`/admin/bookings/${booking.id}#stay-dates`} className="underline underline-offset-2">
              Change the dates
            </Link>
          </p>
        )}
        {/* Optional, not a check-in blocker - check-in is the moment reception is already looking
            at this row, so it's the natural place to offer linking a guest, but the backend
            doesn't require one to check in. */}
        {action === "checkin" && (
          <div className="mt-1">
            <GuestLinkEditor booking={booking} onSaved={onChanged} />
          </div>
        )}
        {error && <p className="mt-2 text-xs text-coral">{error}</p>}
      </div>
      <div className="flex gap-2 shrink-0">
        {action === "checkin" && (
          <>
            {!checkInClosed && (
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={busy || needsRoom}
                title={roomNeeded?.reason}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                {busy ? "…" : "Check in"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMarkingNoShow(true)}
              disabled={busy}
              className="rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              No-show
            </button>
          </>
        )}
        {action === "checkout" && (
          <button
            type="button"
            onClick={() => setCheckingOut(true)}
            disabled={busy}
            className={`rounded-full transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50 ${
              staying && !overdue ? "border border-cream/25 hover:border-cream/50" : "bg-coral hover:bg-coraldeep"
            }`}
          >
            {busy ? "…" : "Check out"}
          </button>
        )}
      </div>
      {checkingIn && (
        <CheckInDialog
          bookingId={booking.id}
          guestName={booking.guestName}
          roomLabel={arrivalRoomLabel}
          roomDirty={roomDirty}
          occupant={occupant}
          onBack={() => {
            setCheckingIn(false);
            // The board may be behind what the server just said in the dialog.
            if (occupant) onChanged();
          }}
          onDone={(result) => {
            setCheckingIn(false);
            onCheckedIn(entry, result, true);
          }}
        />
      )}
      {checkingOut && (
        <CheckOutDialog
          bookingId={booking.id}
          guestName={booking.guestName}
          checkOut={booking.checkOut}
          onBack={() => setCheckingOut(false)}
          onDone={(result) => {
            setCheckingOut(false);
            onCheckedOut(entry, result);
          }}
        />
      )}
      {markingNoShow && (
        <ConfirmActionDialog
          eyebrow="No-show"
          title={`Mark ${booking.guestName} as a no-show?`}
          confirmLabel="Mark no-show"
          busyLabel="Saving…"
          action={async () => {
            const result = await markBookingNoShow(booking.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setMarkingNoShow(false);
            onNoShow(entry);
          }}
          onBack={() => setMarkingNoShow(false)}
        >
          <NoShowExplanation />
        </ConfirmActionDialog>
      )}
    </div>
  );
}
