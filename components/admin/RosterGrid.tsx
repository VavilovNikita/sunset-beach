"use client";

import RosterEmptyMonth from "@/components/admin/RosterEmptyMonth";
import StaffAreaHeaderRow from "@/components/admin/StaffAreaHeaderRow";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import SickLeaveDialog from "@/components/admin/SickLeaveDialog";
import CertificatePanel from "@/components/admin/CertificatePanel";
import { closeOnBackdrop } from "@/lib/backdrop";
import { listMedicalCertificates } from "@/lib/medicalCertificateClient";
import { isSickDay, sickCellActions, sickLeaveRange } from "@/lib/medicalLeave";
import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useScrollToToday } from "@/lib/useScrollToToday";
import { hotelDateKey } from "@/lib/hotelDate";
import { useTapOrDoubleClick } from "@/lib/useTapOrDoubleClick";
import { useOnRosterAction } from "@/lib/rosterActionSignal";
import { rosterDialogAnswer, type RosterDialogAnswer } from "@/lib/rosterDialogAnswer";
import {
  chipAppearanceFor,
  classifyRosterDrop,
  rosterDropProblem,
  groupByStaffArea,
  rosterDisplayGroups,
  STAFF_AREAS,
  STAFF_AREA_LABELS,
  type RosterDragSource,
  type RosterDropTarget,
} from "@/lib/rosterGrid";
import {
  createRosterEntry,
  deleteRosterEntry,
  moveRosterEntry,
  reassignRosterEntry,
  setRosterEntryLocked,
  swapRosterEntries,
  updateUserStaffArea,
} from "@/lib/rosterClient";
import type {
  MedicalCertificate,
  RosterEntry,
  RosterMonth,
  ShiftChangeRequestType,
  ShiftCode,
  StaffArea,
} from "@/lib/types";
import { formatDate } from "@/lib/formatDate";
import { coverageWarningFor, datesOfMonth, describeShiftHours, isWeekendDate, weekdayAbbrFor } from "@/lib/rosterGrid";

type DragState = {
  source: RosterDragSource;
  targetEmployeeUserId: string;
  targetDate: string;
  targetEntry: { id: string; locked: boolean } | null;
};

function cellUnderPointer(e: React.PointerEvent): { employeeUserId: string; date: string } | null {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]");
  if (!el || el.dataset.employeeUserId === undefined || el.dataset.date === undefined) return null;
  return { employeeUserId: el.dataset.employeeUserId, date: el.dataset.date };
}

// Same DOM-attribute hit-test convention as BookingCalendarGrid's barUnderPointer - survives any
// future layout change, unlike coordinate math. Occupied cells carry data-entry-id on the same
// element as data-cell (a roster cell IS its own entry chip, no separate floating bar layer),
// so closest("[data-entry-id]") naturally takes priority over closest("[data-cell]") only when
// the pointer is actually over an occupied cell.
function entryUnderPointer(e: React.PointerEvent, excludeEntryId: string): { entryId: string; employeeUserId: string; date: string; locked: boolean } | null {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-entry-id]");
  if (!el || el.dataset.entryId === undefined || el.dataset.employeeUserId === undefined || el.dataset.date === undefined) return null;
  if (el.dataset.entryId === excludeEntryId) return null;
  return { entryId: el.dataset.entryId, employeeUserId: el.dataset.employeeUserId, date: el.dataset.date, locked: el.dataset.locked === "true" };
}

// A shift with a waiting request carries this mark - a small hourglass drawn as a shape, not another colour (the
// palette is full) - and it opens the request. It sits inside a draggable cell, so it must not start a drag or a
// tap-to-open of its own.
function PendingRequestMark({ requestId, type }: { requestId: string; type?: ShiftChangeRequestType }) {
  const label = `A request to ${type === "MOVE" ? "move this shift" : "take this day off"} is waiting - open it`;
  return (
    <Link
      href={`/admin/shift-requests?highlight=${encodeURIComponent(requestId)}`}
      title={label}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="inline-flex"
    >
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" className="text-sea">
        <path d="M2 1h8M2 11h8M3 1c0 3 2 3.5 3 5-1 1.5-3 2-3 5M9 1c0 3-2 3.5-3 5 1 1.5 3 2 3 5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </Link>
  );
}

// A sick day with its certificate: a paperclip that opens it. A shape in the chip's own text colour (the
// palette is full). Like PendingRequestMark it sits inside a draggable cell and must not start a drag.
function CertificateMark({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      title="Medical certificate - open it"
      aria-label="Medical certificate - open it"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="print:hidden inline-flex"
    >
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
        <path
          d="M8.5 3.5v5a2.5 2.5 0 0 1-5 0v-6a1.5 1.5 0 0 1 3 0v5.5a.5.5 0 0 1-1 0V3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

// A sick day without one: an empty dashed ring.
function NoCertificateMark() {
  return (
    <span title="No certificate" role="img" aria-label="No certificate" className="print:hidden inline-flex">
      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
        <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.6" />
      </svg>
    </span>
  );
}

export default function RosterGrid({
  data,
  year,
  month,
  shiftCodes,
  isAdmin,
  readOnly = false,
  canRecordSickLeave,
  mayHandleCertificates,
  mayDeleteCertificates,
}: {
  data: RosterMonth;
  year: number;
  month: number;
  shiftCodes: ShiftCode[];
  isAdmin: boolean;
  // The HR director reads the grid: no drag, no assigning a shift, no Lock/Remove - a shift can still be
  // opened to read it. Sick leave is their one write (canRecordSickLeave), offered on the same clicks.
  readOnly?: boolean;
  // ADMIN and the HR director. Without it a sick day shows its code and nothing else, and cannot be moved.
  canRecordSickLeave: boolean;
  mayHandleCertificates: boolean;
  mayDeleteCertificates: boolean;
}) {
  const router = useRouter();
  const dates = datesOfMonth(year, month);
  // The hotel's date, same as the booking calendar - not the browser's or UTC's.
  const todayKey = hotelDateKey(new Date());
  const scrollRef = useScrollToToday(`${year}-${month}`);
  const entriesByKey = new Map(data.entries.map((e) => [`${e.employeeUserId}|${e.date}`, e]));

  // An employee with zero entries anywhere in the visible month doesn't earn a row by default -
  // someone from a past season, or an account (like an admin's own) that exists for another
  // reason, shouldn't cost a permanent scroll. Toggled back on to add a first shift for someone
  // who genuinely has none yet - see the checkbox below the grid header.
  const [showEmptyRows, setShowEmptyRows] = useState(false);
  const employeeIdsWithEntries = new Set(data.entries.map((e) => e.employeeUserId));

  const allGroups = groupByStaffArea(data.employees);
  const hiddenCount = allGroups.reduce(
    (sum, g) => sum + g.employees.filter((e) => !employeeIdsWithEntries.has(e.id)).length,
    0
  );
  // A department nobody is rostered in this month stays on screen with an explicit message
  // instead of silently disappearing - see rosterDisplayGroups.
  const groups = rosterDisplayGroups(allGroups, employeeIdsWithEntries, showEmptyRows);
  const monthIsEmpty = data.entries.length === 0;

  // Bulk-fixes staffArea for accounts an import created without one (see User.staffArea's own
  // description) - ADMIN only, since that field lives under /users/**, deliberately outside the
  // ordinary role hierarchy (see the backend CLAUDE.md's Authorization section), even though this
  // page itself is MANAGER+. Scoped to the "No area set" group - that's the only place this is
  // ever needed, and the only place `isAdmin` renders a checkbox or this bar at all.
  const [bulkSelected, setBulkSelected] = useState<Set<string>>(new Set());
  const [bulkArea, setBulkArea] = useState<StaffArea | "">("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  function toggleBulkSelected(employeeUserId: string) {
    setBulkSelected((prev) => {
      const next = new Set(prev);
      if (next.has(employeeUserId)) next.delete(employeeUserId);
      else next.add(employeeUserId);
      return next;
    });
  }

  async function handleBulkAssign() {
    if (!bulkArea || bulkSelected.size === 0) return;
    clearGridErrors();
    setBulkSaving(true);
    setBulkError(null);
    const ids = Array.from(bulkSelected);
    const results = await Promise.all(ids.map((id) => updateUserStaffArea(id, bulkArea)));
    setBulkSaving(false);
    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0) {
      setBulkError(`${failed.length} of ${ids.length} failed - ${(failed[0] as { ok: false; error: string }).error}`);
      return;
    }
    setBulkSelected(new Set());
    setBulkArea("");
    router.refresh();
  }

  // Hotel-wide daily totals - what the manager actually reads, brought back under the grid
  // instead of living only on the Coverage tab (which only ever shows the configured minimums,
  // never a day's real numbers). "Off" is the absence of an entry, never a row of its own (see
  // RosterEntry's own convention) - never derived from a shift code's own flags. "Absent" counts
  // by the shift code's own kind (ABSENCE) - not by matching code text against the literal
  // string "PH", which used to break silently the moment a code was retyped (see ShiftCode.kind's
  // own comment). An unconfirmed code (kind null) simply doesn't count as absent yet - undercounting
  // until confirmed beats guessing. Guarded by employeeIds so a since-deactivated employee's old
  // entry (still in data.entries, no longer in data.employees) can't inflate "working"/"absent" or
  // produce a negative "off".
  // Active employees only: GET /roster also lists a deactivated one who still has entries or punches
  // that month (greyed out below, same people as the exports), but they are not part of the day's
  // headcount - the backend's coverage figures leave them out too.
  const employeeIds = new Set(data.employees.filter((e) => e.active).map((e) => e.id));
  const workingByDate = new Map<string, number>();
  const absentByDate = new Map<string, number>();
  const presentByDate = new Map<string, number>();
  for (const e of data.entries) {
    if (!employeeIds.has(e.employeeUserId)) continue;
    presentByDate.set(e.date, (presentByDate.get(e.date) ?? 0) + 1);
    if (e.shiftCode.countsAsWorked) workingByDate.set(e.date, (workingByDate.get(e.date) ?? 0) + 1);
    if (e.shiftCode.kind === "ABSENCE") absentByDate.set(e.date, (absentByDate.get(e.date) ?? 0) + 1);
  }
  function coverageWarningsFor(date: string) {
    return (data.coverageWarnings ?? []).filter((w) => w.date === date);
  }
  // Sick leave is moved and removed by ADMIN and the HR director only: for anyone else the cell is held like a locked one.
  const sickHeld = (entry: RosterEntry) => !canRecordSickLeave && isSickDay(entry);

  const { note: notePointerType, bind: bindTapOrDoubleClick } = useTapOrDoubleClick();
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<RosterEntry | null>(null);
  const [createTarget, setCreateTarget] = useState<{ employeeUserId: string; employeeName: string; date: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // The server's sentence about a saved shift that runs into the next one; a warning, the shift is in place.
  const [overlapNotice, setOverlapNotice] = useState<string | null>(null);

  // Sick leave: the dialog, the removal waiting for a yes, and the certificate being looked at. Each opens over
  // whatever it was started from, and finishing closes both.
  const [sickDialog, setSickDialog] = useState<{ mode: "record" | "certificate"; employeeUserId: string; from: string; to: string } | null>(null);
  const [removeSick, setRemoveSick] = useState<RosterEntry | null>(null);
  const [certificate, setCertificate] = useState<MedicalCertificate | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  // A refusal is shown where its button is: in the shift's panel or the assign dialog (dialogError), otherwise
  // above the table (actionError). Both are about the action just tried: the next one - a press in a dialog,
  // opening one, a drop, the toolbar - starts without them, and so does another month. Called when something
  // has actually begun - never on pointerdown or on a click that may be half of a double-click, since the line
  // above the table moves the grid under the pointer when it goes.
  function clearGridErrors() {
    setOverlapNotice(null);
    setActionError(null);
    setDialogError(null);
  }
  useEffect(() => {
    clearGridErrors();
    setBulkError(null);
  }, [year, month]);
  useOnRosterAction(clearGridErrors);

  // The dialog with buttons of its own on screen - the shift's panel or the assign dialog. Each opening takes
  // the next number, so an answer can tell its dialog from one closed or opened since (lib/rosterDialogAnswer).
  const dialogNumberRef = useRef(0);
  const openDialog = selectedEntry || createTarget ? dialogNumberRef.current : null;
  const openDialogRef = useRef(openDialog);
  openDialogRef.current = openDialog;
  // The request a button of a dialog is waiting for: that dialog's action buttons are held until the answer.
  // `button` is "lock", "remove", "certificate" or the shift code being assigned.
  const [pending, setPending] = useState<{ dialog: number; button: string } | null>(null);
  const waitingFor = pending && pending.dialog === openDialog ? pending.button : null;
  const held = waitingFor !== null;

  function openShift(entry: RosterEntry) {
    clearGridErrors();
    dialogNumberRef.current += 1;
    setSelectedEntry(entry);
  }

  function openAssign(target: { employeeUserId: string; employeeName: string; date: string }) {
    clearGridErrors();
    dialogNumberRef.current += 1;
    setCreateTarget(target);
  }

  function showRefusal(message: string, answer: RosterDialogAnswer) {
    if (answer === "refusalInDialog") setDialogError(message);
    else setActionError(message);
  }

  // One request from a button of the open dialog. `apply` is what a success does to that dialog; it is skipped
  // when the dialog is gone, and the grid is refreshed either way.
  async function askFromDialog<T>(
    button: string,
    request: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>,
    apply: (data: T) => void
  ) {
    const from = openDialogRef.current;
    if (from === null) return;
    clearGridErrors();
    setPending({ dialog: from, button });
    const result = await request();
    setPending((p) => (p?.dialog === from ? null : p));
    const answer = rosterDialogAnswer(from, openDialogRef.current, !result.ok);
    if (!result.ok) {
      showRefusal(result.error, answer);
      return;
    }
    if (answer === "apply") apply(result.data);
    router.refresh();
  }

  function openSickDialog(mode: "record" | "certificate", employeeUserId: string, date: string) {
    clearGridErrors();
    setSickDialog({ mode, employeeUserId, ...sickLeaveRange(data.entries, employeeUserId, date) });
  }

  // `from` is the dialog whose button asked; the paperclip on the grid has none.
  async function openCertificate(entry: RosterEntry, from: number | null = null) {
    clearGridErrors();
    if (from !== null) setPending({ dialog: from, button: "certificate" });
    const result = await listMedicalCertificates({ employeeUserId: entry.employeeUserId, from: entry.date, to: entry.date });
    if (from !== null) setPending((p) => (p?.dialog === from ? null : p));
    const found = result.ok ? (result.data.find((c) => c.id === entry.certificateId) ?? result.data[0]) : undefined;
    const answer = rosterDialogAnswer(from, openDialogRef.current, !found);
    if (!found) {
      showRefusal(result.ok ? "That certificate is no longer there." : result.error, answer);
      if (result.ok) router.refresh();
      return;
    }
    if (answer === "apply") setCertificate(found);
  }

  function sickSaved() {
    setSickDialog(null);
    setSelectedEntry(null);
    setCreateTarget(null);
    router.refresh();
  }

  const activeIds = new Set(data.employees.filter((e) => e.active).map((e) => e.id));
  const selectedSick = selectedEntry
    ? sickCellActions({
        canRecord: canRecordSickLeave,
        mayHandleFiles: mayHandleCertificates,
        employeeActive: activeIds.has(selectedEntry.employeeUserId),
        entry: selectedEntry,
      })
    : null;

  // Same rule the booking calendar and spa grid settled on (see the frontend CLAUDE.md's own
  // drag-notes section): a drag has an ambiguous drop point and nothing here shows an optimistic
  // position, so nothing may apply until confirmed. One state per classification, same shape as
  // BookingCalendarGrid's scheduleConfirm/swapConfirm - the release only ever opens one of these,
  // never calls the API directly (see openDragConfirm, below).
  const [moveConfirm, setMoveConfirm] = useState<{
    entryId: string;
    employeeName: string;
    shiftCode: string;
    fromDate: string;
    toDate: string;
    status: "confirm" | "loading" | "error";
    error?: string;
  } | null>(null);
  // A reassign takes a shift off an employee who was never dragged or clicked - the dialog says
  // so explicitly (loses/gains), not just "from -> to", since "where it lands" alone would read
  // as routine and bury the one thing worth double-checking: whose day this used to be.
  const [reassignConfirm, setReassignConfirm] = useState<{
    entryId: string;
    fromEmployeeName: string;
    toEmployeeUserId: string;
    toEmployeeName: string;
    date: string;
    shiftCode: string;
    status: "confirm" | "loading" | "error";
    error?: string;
  } | null>(null);
  // Per RosterSwapInput's own backend description: (date, shiftCodeId) trades between the two
  // entries, employeeUserId stays put on each - "exchange two employees' days", not a table/
  // room swap. Both sides named, same two-line shape as the calendar/spa swap dialogs.
  const [swapConfirm, setSwapConfirm] = useState<{
    entryId: string;
    otherEntryId: string;
    employeeAName: string;
    dateA: string;
    shiftCodeA: string;
    employeeBName: string;
    dateB: string;
    shiftCodeB: string;
    status: "confirm" | "loading" | "error";
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!dragState) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDragState(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dragState]);

  function onChipPointerDown(e: React.PointerEvent<HTMLDivElement>, entry: RosterEntry) {
    notePointerType(e);
    if (entry.locked || sickHeld(entry)) {
      // A locked shift does not drag (the server refuses it too). Say why when the press turns into a
      // drag attempt - not on the press itself, which is also the first half of a click.
      const start = { x: e.clientX, y: e.clientY };
      const onUp = (up: PointerEvent) => {
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (Math.hypot(up.clientX - start.x, up.clientY - start.y) > 8) {
          setActionError(
            sickHeld(entry)
              ? "Only the HR director and administrators can move sick leave."
              : "This shift is locked and can't be moved. Open it and press Unlock first."
          );
        }
      };
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      source: { entryId: entry.id, employeeUserId: entry.employeeUserId, date: entry.date },
      targetEmployeeUserId: entry.employeeUserId,
      targetDate: entry.date,
      targetEntry: null,
    });
  }

  function onDragPointerMove(e: React.PointerEvent) {
    if (!dragState) return;
    const hovered = entryUnderPointer(e, dragState.source.entryId);
    if (hovered) {
      setDragState({
        ...dragState,
        targetEmployeeUserId: hovered.employeeUserId,
        targetDate: hovered.date,
        targetEntry: { id: hovered.entryId, locked: hovered.locked },
      });
      return;
    }
    const cell = cellUnderPointer(e);
    if (!cell) return;
    setDragState({ ...dragState, targetEmployeeUserId: cell.employeeUserId, targetDate: cell.date, targetEntry: null });
  }

  // Classifies the drop and opens the matching confirm dialog - never calls the API itself. A drop that changes nothing
  // says why above the table, except a shift put back where it was.
  function openDragConfirm(source: RosterDragSource, target: RosterDropTarget | null) {
    const problem = rosterDropProblem(source, target);
    if (problem) {
      setActionError(problem);
      return;
    }
    if (!target) return;
    const classification = classifyRosterDrop(source, target);
    if (classification.kind === "cancel") return;

    const sourceEntry = entriesByKey.get(`${source.employeeUserId}|${source.date}`);
    if (!sourceEntry) return;
    clearGridErrors();

    if (classification.kind === "move") {
      setMoveConfirm({
        entryId: classification.entryId,
        employeeName: sourceEntry.employeeName,
        shiftCode: sourceEntry.shiftCode.code,
        fromDate: sourceEntry.date,
        toDate: classification.date,
        status: "confirm",
      });
      return;
    }

    if (classification.kind === "reassign") {
      const toEmployee = data.employees.find((emp) => emp.id === classification.employeeUserId);
      setReassignConfirm({
        entryId: classification.entryId,
        fromEmployeeName: sourceEntry.employeeName,
        toEmployeeUserId: classification.employeeUserId,
        toEmployeeName: toEmployee?.name ?? classification.employeeUserId,
        date: sourceEntry.date,
        shiftCode: sourceEntry.shiftCode.code,
        status: "confirm",
      });
      return;
    }

    const otherEntry = data.entries.find((e) => e.id === classification.otherEntryId);
    if (!otherEntry) return;
    setSwapConfirm({
      entryId: classification.entryId,
      otherEntryId: classification.otherEntryId,
      employeeAName: sourceEntry.employeeName,
      dateA: sourceEntry.date,
      shiftCodeA: sourceEntry.shiftCode.code,
      employeeBName: otherEntry.employeeName,
      dateB: otherEntry.date,
      shiftCodeB: otherEntry.shiftCode.code,
      status: "confirm",
    });
  }

  function onDragPointerUp(e: React.PointerEvent) {
    if (!dragState) return;
    const finished = dragState;
    setDragState(null);

    // Recomputed fresh from the release point, not from finished.targetEntry - the same "don't
    // trust the last thing pointermove happened to see" principle BookingCalendarGrid's own
    // onDragPointerUp documents.
    const hovered = entryUnderPointer(e, finished.source.entryId);
    const cell = cellUnderPointer(e);
    const target: RosterDropTarget | null = hovered
      ? { employeeUserId: hovered.employeeUserId, date: hovered.date, entry: { id: hovered.entryId, locked: hovered.locked } }
      : cell
        ? { employeeUserId: cell.employeeUserId, date: cell.date, entry: null }
        : null;
    openDragConfirm(finished.source, target);
  }

  function onDragPointerCancel() {
    setDragState(null);
  }

  async function confirmMove() {
    if (!moveConfirm) return;
    setMoveConfirm({ ...moveConfirm, status: "loading" });
    const result = await moveRosterEntry(moveConfirm.entryId, { date: moveConfirm.toDate });
    if (!result.ok) {
      setMoveConfirm((prev) => (prev ? { ...prev, status: "error", error: result.error } : prev));
      return;
    }
    setMoveConfirm(null);
    setOverlapNotice(result.data.warning ?? null);
    router.refresh();
  }

  async function confirmReassign() {
    if (!reassignConfirm) return;
    setReassignConfirm({ ...reassignConfirm, status: "loading" });
    const result = await reassignRosterEntry(reassignConfirm.entryId, { employeeUserId: reassignConfirm.toEmployeeUserId });
    if (!result.ok) {
      setReassignConfirm((prev) => (prev ? { ...prev, status: "error", error: result.error } : prev));
      return;
    }
    setReassignConfirm(null);
    setOverlapNotice(result.data.warning ?? null);
    router.refresh();
  }

  async function confirmSwap() {
    if (!swapConfirm) return;
    setSwapConfirm({ ...swapConfirm, status: "loading" });
    const result = await swapRosterEntries(swapConfirm.entryId, { otherEntryId: swapConfirm.otherEntryId });
    if (!result.ok) {
      setSwapConfirm((prev) => (prev ? { ...prev, status: "error", error: result.error } : prev));
      return;
    }
    setSwapConfirm(null);
    setOverlapNotice(result.data.warning ?? null);
    router.refresh();
  }

  function handleToggleLock(entry: RosterEntry) {
    return askFromDialog("lock", () => setRosterEntryLocked(entry.id, !entry.locked), setSelectedEntry);
  }

  function handleDelete(entry: RosterEntry) {
    return askFromDialog("remove", () => deleteRosterEntry(entry.id), () => setSelectedEntry(null));
  }

  function handleCreate(shiftCodeId: string) {
    if (!createTarget) return;
    const { employeeUserId, date } = createTarget;
    return askFromDialog(shiftCodeId, async () => {
      const result = await createRosterEntry({ employeeUserId, date, shiftCodeId });
      if (result.ok) setOverlapNotice(result.data.warning ?? null);
      return result;
    }, () => setCreateTarget(null));
  }

  // Back closes an open dialog instead of leaving the roster; a running request keeps its confirm open.
  useCloseOnBrowserBack(selectedEntry !== null, () => setSelectedEntry(null));
  useCloseOnBrowserBack(createTarget !== null, () => setCreateTarget(null));
  useCloseOnBrowserBack(moveConfirm !== null, () => {
    if (moveConfirm?.status !== "loading") setMoveConfirm(null);
  });
  useCloseOnBrowserBack(reassignConfirm !== null, () => {
    if (reassignConfirm?.status !== "loading") setReassignConfirm(null);
  });
  useCloseOnBrowserBack(swapConfirm !== null, () => {
    if (swapConfirm?.status !== "loading") setSwapConfirm(null);
  });

  return (
    <div>
      {actionError && (
        <p className="print:hidden text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3 mb-4">{actionError}</p>
      )}

      {overlapNotice && (
        <p role="status" className="print:hidden text-sm text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-xl px-4 py-3 mb-4">
          {overlapNotice}
        </p>
      )}

      {/* Keyed by month, as the toolbar is: a refusal said about one empty month must not stand over the next. */}
      {monthIsEmpty && (
        <RosterEmptyMonth key={`${year}-${month}`} year={year} month={month} canEdit={!readOnly} onStart={clearGridErrors} />
      )}

      <label
        className={`print:hidden inline-flex items-center gap-2 text-sm mb-3 rounded-lg px-3 py-2 ${
          hiddenCount > 0 ? "bg-amber-400/10 border border-amber-400/30 text-amber-400" : "text-cream/50"
        }`}
      >
        <input
          type="checkbox"
          checked={showEmptyRows}
          onChange={(e) => setShowEmptyRows(e.target.checked)}
          className="accent-coral"
        />
        {hiddenCount > 0 ? (
          <>
            <span className="font-medium">{hiddenCount}</span> {hiddenCount === 1 ? "employee has" : "employees have"} no shifts this month and{" "}
            {showEmptyRows ? "are shown — hide them" : "are hidden — show them"}
          </>
        ) : (
          "Show employees with no shifts this month (0)"
        )}
      </label>

      <div ref={scrollRef} role="region" aria-label="Roster grid" tabIndex={0} className="overflow-auto max-h-[calc(100vh-13rem)] min-h-[20rem] print:max-h-none print:min-h-0 print:overflow-visible border border-cream/10 print:border-0 rounded-xl print:rounded-none">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-30 print:static bg-ink2 text-left px-3 py-2 eyebrow text-cream/40 min-w-[180px]">Employee</th>
              {dates.map((d) => {
                const isToday = d === todayKey;
                const isWeekend = isWeekendDate(d);
                return (
                  <th
                    key={d}
                    data-today={isToday || undefined}
                    className={`sticky top-0 z-20 print:static px-1 py-2 text-center text-xs min-w-[44px] border-l ${
                      isToday ? "border-l-2 border-l-cream" : "border-cream/10"
                    } ${isWeekend ? "bg-ink3" : "bg-ink2"} ${isToday ? "text-cream" : "text-cream/40"}`}
                  >
                    <div className={isToday ? "font-semibold" : ""}>{Number(d.slice(8, 10))}</div>
                    <div className="eyebrow">{weekdayAbbrFor(d)}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.area ?? "none"}>
                <StaffAreaHeaderRow area={group.area} colSpan={dates.length + 1} />
                {group.area && data.coverageWarnings && (
                  <tr key={`${group.area}-coverage`}>
                    <td className="sticky left-0 bg-ink px-3 py-1 text-xs text-cream/30">Coverage</td>
                    {dates.map((d) => {
                      // Nobody is rostered at all, so every area would be "below minimum": that is the empty month, not a shortage.
                      const warning = monthIsEmpty ? undefined : coverageWarningFor(data.coverageWarnings ?? [], group.area as StaffArea, d);
                      const isToday = d === todayKey;
                      const isWeekend = isWeekendDate(d);
                      return (
                        <td
                          key={d}
                          className={`text-center text-[10px] py-1 border-l ${isToday ? "border-l-2 border-l-cream" : "border-cream/10"} ${
                            warning ? "bg-coral/20 text-coral" : isWeekend ? "bg-ink3/20 text-cream/20" : "text-cream/20"
                          }`}
                          title={warning ? `${warning.workingCount} working, minimum ${warning.minimumWorking}` : undefined}
                        >
                          {warning ? `${warning.workingCount}/${warning.minimumWorking}` : ""}
                        </td>
                      );
                    })}
                  </tr>
                )}
                {group.area === null && isAdmin && (
                  <tr key="bulk-assign-area" className="print:hidden">
                    <td colSpan={dates.length + 1} className="bg-ink2/30 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-cream/50">{bulkSelected.size} selected</span>
                        <select
                          aria-label="Area for the selected employees"
                          value={bulkArea}
                          onChange={(e) => setBulkArea(e.target.value as StaffArea | "")}
                          className="bg-ink2 border border-cream/20 rounded-lg px-2 py-1 text-cream text-xs focus:outline-none focus:border-coral"
                        >
                          <option value="">Assign area…</option>
                          {STAFF_AREAS.map((a) => (
                            <option key={a} value={a}>
                              {STAFF_AREA_LABELS[a]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleBulkAssign}
                          disabled={!bulkArea || bulkSelected.size === 0 || bulkSaving}
                          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-3 py-1 text-xs font-medium disabled:opacity-50"
                        >
                          {bulkSaving ? "…" : `Assign to ${bulkSelected.size}`}
                        </button>
                        {bulkError && <span className="text-coral">{bulkError}</span>}
                      </div>
                    </td>
                  </tr>
                )}
                {group.employees.length === 0 && group.hiddenEmployeeCount > 0 && (
                  <tr key={`${group.area ?? "none"}-empty`}>
                    <td colSpan={dates.length + 1} className="px-3 py-3 text-sm text-cream/50">
                      <span className="sticky left-0 inline-block">
                        No shifts assigned to anyone in {group.area ? STAFF_AREA_LABELS[group.area] : "this group"} this month (
                        {group.hiddenEmployeeCount} {group.hiddenEmployeeCount === 1 ? "employee" : "employees"} hidden).{" "}
                        <button
                          type="button"
                          onClick={() => setShowEmptyRows(true)}
                          className="print:hidden text-sea hover:text-coral transition-colors underline underline-offset-4"
                        >
                          Show them
                        </button>
                      </span>
                    </td>
                  </tr>
                )}
                {group.employees.map((emp) => (
                  <tr key={emp.id} className={emp.active ? undefined : "opacity-60"}>
                    <td className="sticky left-0 bg-ink px-3 py-2 truncate max-w-[180px]" title={emp.active ? undefined : "Deactivated - shifts can't be assigned"}>
                      {group.area === null && isAdmin && (
                        <input
                          type="checkbox"
                          checked={bulkSelected.has(emp.id)}
                          onChange={() => toggleBulkSelected(emp.id)}
                          className="print:hidden mr-2 accent-coral"
                          aria-label={`Select ${emp.name} for bulk area assignment`}
                        />
                      )}
                      {emp.name}
                      {!emp.active && <span className="ml-1.5 text-xs italic text-cream/50">(deactivated)</span>}
                    </td>
                    {dates.map((d) => {
                      // A deactivated employee keeps the shifts they worked this month, greyed out and
                      // read-only: no new shift by clicking an empty day, and none of their cells is a
                      // drag source or drop target (the server refuses to assign them anything). A
                      // click on one of their shifts still opens it - it can be deleted.
                      const isToday = d === todayKey;
                      const isWeekend = isWeekendDate(d);
                      const entry = entriesByKey.get(`${emp.id}|${d}`);
                      const isDragSource = dragState?.source.entryId === entry?.id;
                      const isDropTarget = dragState !== null && dragState.targetEmployeeUserId === emp.id && dragState.targetDate === d;
                      // entryUnderPointer already excludes the dragged entry's own id, so a
                      // present targetEntry here is always a genuine other entry - locked is the
                      // only way it can still be an invalid target.
                      const dropInvalid = isDropTarget && dragState!.targetEntry !== null && dragState!.targetEntry.locked;
                      const dropIsSwap = isDropTarget && dragState!.targetEntry !== null && !dropInvalid;

                      const borderClass = isToday ? "border-l-2 border-l-cream" : "border-cream/10";

                      if (!entry && (!emp.active || (readOnly && !canRecordSickLeave))) {
                        return <td key={d} className={`h-11 border-l ${borderClass} ${isWeekend ? "bg-ink3/20" : ""}`} />;
                      }

                      if (!entry) {
                        return (
                          <td
                            key={d}
                            data-cell
                            data-employee-user-id={emp.id}
                            data-date={d}
                            onPointerMove={onDragPointerMove}
                            onPointerUp={onDragPointerUp}
                            onPointerCancel={onDragPointerCancel}
                            onClick={() => openAssign({ employeeUserId: emp.id, employeeName: emp.name, date: d })}
                            className={`h-11 border-l ${borderClass} cursor-cell hover:bg-cream/5 ${
                              isDropTarget && !dropIsSwap ? "bg-sea/10 ring-1 ring-inset ring-sea" : isWeekend ? "bg-ink3/20" : ""
                            }`}
                          />
                        );
                      }

                      const tapHandlers = bindTapOrDoubleClick(() => openShift(entry));
                      const appearance = chipAppearanceFor(entry.shiftCode);
                      const dragProps = emp.active && !readOnly
                        ? {
                            "data-cell": true,
                            "data-entry-id": entry.id,
                            "data-employee-user-id": emp.id,
                            "data-date": d,
                            "data-locked": entry.locked || sickHeld(entry),
                            onPointerDown: (e: React.PointerEvent<HTMLTableCellElement>) => onChipPointerDown(e, entry),
                            onPointerMove: onDragPointerMove,
                            onPointerUp: onDragPointerUp,
                            onPointerCancel: onDragPointerCancel,
                          }
                        : {};
                      return (
                        <td
                          key={d}
                          {...dragProps}
                          onClick={tapHandlers.onClick}
                          onDoubleClick={tapHandlers.onDoubleClick}
                          title={`${entry.shiftCode.code} · ${describeShiftHours(entry.shiftCode)}${entry.note ? ` · ${entry.note}` : ""}${
                            canRecordSickLeave && isSickDay(entry) && !entry.certificateId ? " · No certificate" : ""
                          }`}
                          className={`h-11 border-l ${borderClass} text-center align-middle select-none ${isWeekend ? "bg-ink3/20" : ""} ${
                            // touch-none on every draggable chip, set statically (never inside
                            // onChipPointerDown): without it a finger drag pans the grid and fires
                            // pointercancel on the first move. Same as PropertyMapView's tiles.
                            !emp.active || readOnly ? "cursor-pointer" : entry.locked || sickHeld(entry) ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing touch-none"
                          } ${isDragSource ? "opacity-40" : ""} ${dropIsSwap ? "ring-2 ring-sea" : ""} ${dropInvalid ? "ring-2 ring-coral" : ""}`}
                        >
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs ${
                              appearance ? "" : "bg-ink2/60 border border-cream/10"
                            }`}
                            style={appearance ? { ...appearance.style, color: appearance.textColor } : undefined}
                          >
                            {appearance?.glyph && <span aria-hidden="true">{appearance.glyph}</span>}
                            {entry.shiftCode.code}
                            {entry.locked && <span title="Locked">🔒</span>}
                            {entry.note && <span className="text-sea" title={entry.note}>●</span>}
                            {entry.pendingShiftRequestId && (
                              <PendingRequestMark requestId={entry.pendingShiftRequestId} type={entry.pendingShiftRequestType} />
                            )}
                            {canRecordSickLeave &&
                              isSickDay(entry) &&
                              (entry.certificateId ? <CertificateMark onOpen={() => openCertificate(entry)} /> : <NoCertificateMark />)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="sticky left-0 bg-ink2 px-3 py-1.5 text-xs text-cream/50 border-t border-cream/10">Working</td>
              {dates.map((d) => {
                const isToday = d === todayKey;
                const warnings = monthIsEmpty ? [] : coverageWarningsFor(d);
                return (
                  <td
                    key={d}
                    className={`text-center text-xs py-1.5 border-t border-l ${isToday ? "border-l-2 border-l-cream" : "border-cream/10"} ${
                      warnings.length > 0 ? "bg-coral/20 text-coral" : "text-cream/70"
                    }`}
                    title={
                      warnings.length > 0
                        ? warnings.map((w) => `${STAFF_AREA_LABELS[w.staffArea]}: ${w.workingCount}/${w.minimumWorking}`).join(", ")
                        : undefined
                    }
                  >
                    {workingByDate.get(d) ?? 0}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="sticky left-0 bg-ink2 px-3 py-1.5 text-xs text-cream/50">Off</td>
              {dates.map((d) => {
                const isToday = d === todayKey;
                return (
                  <td key={d} className={`text-center text-xs py-1.5 border-l ${isToday ? "border-l-2 border-l-cream" : "border-cream/10"} text-cream/70`}>
                    {employeeIds.size - (presentByDate.get(d) ?? 0)}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="sticky left-0 bg-ink2 px-3 py-1.5 text-xs text-cream/50">Absent</td>
              {dates.map((d) => {
                const isToday = d === todayKey;
                return (
                  <td key={d} className={`text-center text-xs py-1.5 border-l ${isToday ? "border-l-2 border-l-cream" : "border-cream/10"} text-cream/70`}>
                    {absentByDate.get(d) ?? 0}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      {selectedEntry && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60 p-4" {...closeOnBackdrop(() => setSelectedEntry(null))}>
          <div role="dialog" aria-modal="true" aria-label={selectedEntry.employeeName} className="bg-ink2 border border-cream/10 rounded-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow text-sea mb-1">{formatDate(selectedEntry.date)}</p>
            <h2 className="font-display italic text-2xl mb-2">{selectedEntry.employeeName}</h2>
            <p className="text-cream/70 text-sm mb-1">
              Shift: {selectedEntry.shiftCode.code} · {describeShiftHours(selectedEntry.shiftCode)}
            </p>
            {selectedEntry.note && <p className="text-cream/50 text-sm mb-1">Note: {selectedEntry.note}</p>}
            {sickHeld(selectedEntry) && (
              <p className="text-sm text-cream/70 mb-1">Only the HR director and administrators can move or remove sick leave.</p>
            )}
            {canRecordSickLeave && isSickDay(selectedEntry) && (
              <p className="text-sm text-cream/70 mb-1">{selectedEntry.certificateId ? "Certificate on file" : "No certificate"}</p>
            )}
            {selectedEntry.pendingShiftRequestId && (
              <p className="text-sm text-cream/70 mb-1">
                A request to {selectedEntry.pendingShiftRequestType === "MOVE" ? "move this shift" : "take this day off"} is waiting.{" "}
                <Link href={`/admin/shift-requests?highlight=${encodeURIComponent(selectedEntry.pendingShiftRequestId)}`} className="text-sea hover:text-coral transition-colors underline underline-offset-4">
                  Open it
                </Link>
              </p>
            )}
            <div className="flex flex-wrap gap-3 mt-4">
              {selectedSick?.markSick && (
                <button
                  type="button"
                  onClick={() => openSickDialog("record", selectedEntry.employeeUserId, selectedEntry.date)}
                  disabled={held}
                  className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  Mark as MC (sick leave)
                </button>
              )}
              {selectedSick?.attachCertificate && (
                <button
                  type="button"
                  onClick={() => openSickDialog("certificate", selectedEntry.employeeUserId, selectedEntry.date)}
                  disabled={held}
                  className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  Attach certificate
                </button>
              )}
              {selectedSick?.viewCertificate && (
                <button
                  type="button"
                  onClick={() => openCertificate(selectedEntry, openDialog)}
                  disabled={held}
                  className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  {waitingFor === "certificate" ? "Opening…" : "View certificate"}
                </button>
              )}
              {selectedSick?.removeSick && (
                <button
                  type="button"
                  onClick={() => {
                    clearGridErrors();
                    setRemoveSick(selectedEntry);
                  }}
                  disabled={held}
                  className="rounded-full bg-coral/20 hover:bg-coral/30 text-coral transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  Remove MC
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleToggleLock(selectedEntry)}
                  disabled={held}
                  className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  {waitingFor === "lock"
                    ? selectedEntry.locked
                      ? "Unlocking…"
                      : "Locking…"
                    : selectedEntry.locked
                      ? "Unlock"
                      : "Lock"}
                </button>
              )}
              {!readOnly && !selectedEntry.locked && !isSickDay(selectedEntry) && (
                <button
                  type="button"
                  onClick={() => handleDelete(selectedEntry)}
                  disabled={held}
                  className="rounded-full bg-coral/20 hover:bg-coral/30 text-coral transition-colors px-4 py-2 text-sm disabled:opacity-60"
                >
                  {waitingFor === "remove" ? "Removing…" : "Remove"}
                </button>
              )}
              <button type="button" onClick={() => setSelectedEntry(null)} className="text-sm text-cream/50 hover:text-cream transition-colors ml-auto">
                Close
              </button>
            </div>
            {dialogError && <p role="alert" className="text-sm text-coral mt-3">{dialogError}</p>}
          </div>
        </div>
      )}

      {createTarget && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink/60 p-4" {...closeOnBackdrop(() => setCreateTarget(null))}>
          <div role="dialog" aria-modal="true" aria-label={createTarget.employeeName} className="bg-ink2 border border-cream/10 rounded-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow text-sea mb-1">{formatDate(createTarget.date)}</p>
            <h2 className="font-display italic text-2xl mb-4">{createTarget.employeeName}</h2>
            {canRecordSickLeave && (
              <button
                type="button"
                onClick={() => openSickDialog("record", createTarget.employeeUserId, createTarget.date)}
                disabled={held}
                className="rounded-full bg-cream/10 hover:bg-cream/20 transition-colors px-4 py-2 text-sm mb-3 disabled:opacity-60"
              >
                Mark as MC (sick leave)
              </button>
            )}
            {!readOnly && (
              <>
                <p className="eyebrow text-cream/60 mb-2">Assign a shift code</p>
                <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
                  {shiftCodes
                    .filter((c) => c.active && (canRecordSickLeave || !c.requiresCertificate))
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleCreate(c.id)}
                        disabled={held}
                        className="text-left px-3 py-2 rounded-lg hover:bg-cream/10 transition-colors text-sm disabled:opacity-60"
                      >
                        {c.code}{" "}
                        <span className="text-cream/40">
                          · {describeShiftHours(c)} · {waitingFor === c.id ? "Assigning…" : c.staffArea ? STAFF_AREA_LABELS[c.staffArea] : "Shared"}
                        </span>
                      </button>
                    ))}
                </div>
              </>
            )}
            {dialogError && <p role="alert" className="text-sm text-coral mt-3">{dialogError}</p>}
            <button type="button" onClick={() => setCreateTarget(null)} className="text-sm text-cream/50 hover:text-cream transition-colors mt-4">
              Cancel
            </button>
          </div>
        </div>
      )}

      {certificate && (
        <CertificatePanel
          certificate={certificate}
          mayHandleFiles={mayHandleCertificates}
          mayDelete={mayDeleteCertificates}
          onClose={() => setCertificate(null)}
        />
      )}

      {sickDialog && (
        <SickLeaveDialog
          mode={sickDialog.mode}
          employees={data.employees}
          shiftCodes={shiftCodes}
          initial={sickDialog}
          mayHandleFiles={mayHandleCertificates}
          onDone={sickSaved}
          onBack={() => setSickDialog(null)}
        />
      )}

      {removeSick && (
        <ConfirmActionDialog
          eyebrow="Remove MC"
          title={`Remove ${removeSick.shiftCode.code} for ${removeSick.employeeName} on ${formatDate(removeSick.date)}?`}
          confirmLabel="Remove MC"
          busyLabel="Removing…"
          action={async () => {
            const result = await deleteRosterEntry(removeSick.id);
            return result.ok ? null : result.error;
          }}
          onDone={() => {
            setRemoveSick(null);
            setSelectedEntry(null);
            router.refresh();
          }}
          onBack={() => setRemoveSick(null)}
        >
          <p className="text-sm text-cream/60">
            The day becomes a day off - the shift that was there before is not restored. A certificate stays on file.
          </p>
        </ConfirmActionDialog>
      )}

      {moveConfirm && (
        <div className="fixed inset-0 z-50 bg-ink/80 flex items-center justify-center p-4" {...closeOnBackdrop(() => moveConfirm.status !== "loading" && setMoveConfirm(null))}>
          <div role="dialog" aria-busy={moveConfirm.status === "loading"} aria-modal="true" aria-label="Confirm move" className="bg-ink2 border border-cream/15 rounded-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow text-sea mb-1">Confirm move</p>
            <p className="text-cream mb-1">{moveConfirm.employeeName}</p>
            <p className="text-sm text-cream/60 mb-4">
              {moveConfirm.shiftCode}
              <br />
              {formatDate(moveConfirm.fromDate)}
              <span className="text-cream/40"> → </span>
              {formatDate(moveConfirm.toDate)}
            </p>

            {moveConfirm.status === "error" && <p className="text-sm text-coral mb-3">{moveConfirm.error}</p>}

            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                disabled={moveConfirm.status === "loading"}
                onClick={confirmMove}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
              >
                {moveConfirm.status === "loading" ? "Moving…" : "Confirm"}
              </button>
              <button
                type="button"
                disabled={moveConfirm.status === "loading"}
                onClick={() => setMoveConfirm(null)}
                className="text-sm text-cream/60 hover:text-cream transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {reassignConfirm && (
        <div className="fixed inset-0 z-50 bg-ink/80 flex items-center justify-center p-4" {...closeOnBackdrop(() => reassignConfirm.status !== "loading" && setReassignConfirm(null))}>
          <div role="dialog" aria-busy={reassignConfirm.status === "loading"} aria-modal="true" aria-label="Confirm reassign" className="bg-ink2 border border-cream/15 rounded-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow text-sea mb-1">Confirm reassign</p>
            <p className="text-sm text-cream/60 mb-4">This takes a shift off one person and gives it to another - check both before confirming.</p>
            <div className="space-y-2 mb-4 text-sm">
              <p className="text-cream">
                {reassignConfirm.fromEmployeeName}
                <span className="text-cream/40"> loses </span>
                {reassignConfirm.shiftCode}
                <span className="text-cream/40"> · </span>
                {formatDate(reassignConfirm.date)}
              </p>
              <p className="text-cream">
                {reassignConfirm.toEmployeeName}
                <span className="text-cream/40"> gains it</span>
              </p>
            </div>

            {reassignConfirm.status === "error" && <p className="text-sm text-coral mb-3">{reassignConfirm.error}</p>}

            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                disabled={reassignConfirm.status === "loading"}
                onClick={confirmReassign}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
              >
                {reassignConfirm.status === "loading" ? "Reassigning…" : "Confirm"}
              </button>
              <button
                type="button"
                disabled={reassignConfirm.status === "loading"}
                onClick={() => setReassignConfirm(null)}
                className="text-sm text-cream/60 hover:text-cream transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {swapConfirm && (
        <div className="fixed inset-0 z-50 bg-ink/80 flex items-center justify-center p-4" {...closeOnBackdrop(() => swapConfirm.status !== "loading" && setSwapConfirm(null))}>
          <div role="dialog" aria-busy={swapConfirm.status === "loading"} aria-modal="true" aria-label="Confirm swap" className="bg-ink2 border border-cream/15 rounded-xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="eyebrow text-sea mb-1">Confirm swap</p>
            <p className="text-sm text-cream/60 mb-4">This exchanges two people's days - check both before confirming.</p>
            <div className="space-y-2 mb-4 text-sm">
              <p className="text-cream">
                {swapConfirm.employeeAName}
                <span className="text-cream/40"> · </span>
                {formatDate(swapConfirm.dateA)} · {swapConfirm.shiftCodeA}
                <span className="text-cream/40"> → </span>
                {formatDate(swapConfirm.dateB)} · {swapConfirm.shiftCodeB}
              </p>
              <p className="text-cream">
                {swapConfirm.employeeBName}
                <span className="text-cream/40"> · </span>
                {formatDate(swapConfirm.dateB)} · {swapConfirm.shiftCodeB}
                <span className="text-cream/40"> → </span>
                {formatDate(swapConfirm.dateA)} · {swapConfirm.shiftCodeA}
              </p>
            </div>

            {swapConfirm.status === "error" && <p className="text-sm text-coral mb-3">{swapConfirm.error}</p>}

            <div className="flex gap-3 flex-wrap">
              <button
                type="button"
                disabled={swapConfirm.status === "loading"}
                onClick={confirmSwap}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2 text-sm font-medium disabled:opacity-60"
              >
                {swapConfirm.status === "loading" ? "Swapping…" : "Confirm swap"}
              </button>
              <button
                type="button"
                disabled={swapConfirm.status === "loading"}
                onClick={() => setSwapConfirm(null)}
                className="text-sm text-cream/60 hover:text-cream transition-colors disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
