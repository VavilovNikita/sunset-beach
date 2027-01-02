"use client";

import { pillClass } from "@/lib/ui";
import { taskOpenLabel } from "@/lib/maintenanceAge";
import { taskBlockAction, taskBlockState } from "@/lib/maintenanceBlock";
import { addDaysUTC, dateOnlyUTC, toDateKey } from "@/lib/bookings";
import { hotelDateKey } from "@/lib/hotelDate";
import FilePickerButton from "@/components/FilePickerButton";

import { sortUnitsByLabel } from "@/lib/sortRooms";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addMaintenanceTaskBlock,
  createMaintenanceTask,
  extendMaintenanceTaskBlock,
  updateMaintenanceTaskStatus,
} from "@/lib/maintenanceTaskClient";
import type { BlockResponsibleFunction, MaintenanceTask, MaintenanceTaskBlockResult, MaintenanceTaskStatus, RoomUnit } from "@/lib/types";
import { formatDateRange, formatTimestamp, formatTimestampDate } from "@/lib/formatDate";
import UploadedImage from "@/components/UploadedImage";
import ConfirmActionDialog from "@/components/admin/ConfirmActionDialog";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import UnsavedEditsGuard from "@/components/admin/UnsavedEditsGuard";
import BlockFunctionSelect from "@/components/admin/BlockFunctionSelect";

const STATUS_LABEL: Record<MaintenanceTaskStatus, string> = { OPEN: "Open", IN_PROGRESS: "In progress", DONE: "Done" };
const STATUS_CLASS: Record<MaintenanceTaskStatus, string> = {
  OPEN: "bg-coral/15 text-coral",
  IN_PROGRESS: "bg-amber-400/15 text-amber-400",
  DONE: "bg-sea/15 text-sea",
};

type Filter = "open" | "done" | "all";

// Designed for a phone first - the person who notices a problem is standing in the room. Real
// thumb targets (buttons stay at least ~44px tall, no hover-only affordances - every action is a
// visible tap target, not a reveal-on-hover icon like the desktop-oriented admin screens use),
// one component tree shared by every screen size rather than a second /pos-style surface. Not
// role-gated at the page level (any authenticated role can file/read - see the page itself);
// canBlock/canProgress hide only the specific actions those roles/functions can't take, the same
// "hide, don't show a form that 403s" rule as the rest of the admin UI.
export default function MaintenanceTaskBoard({
  initialTasks,
  roomUnits,
  canBlock,
  canProgress,
}: {
  initialTasks: MaintenanceTask[];
  roomUnits: RoomUnit[];
  canBlock: boolean;
  canProgress: boolean;
}) {
  const router = useRouter();
  const [filing, setFiling] = useState(false);
  const [filter, setFilter] = useState<Filter>("open");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sortedUnits = [...roomUnits].filter((u) => u.isActive).sort((a, b) => a.label.localeCompare(b.label));
  const unitLabelById = new Map(roomUnits.map((u) => [u.id, u.label]));

  const visibleTasks = initialTasks.filter((t) => {
    if (filter === "open") return t.status !== "DONE";
    if (filter === "done") return t.status === "DONE";
    return true;
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        {/* The big button only opens the form; the form carries its own Cancel next to its
            submit, so "Report a problem" never turns into a large coral Cancel in the same spot. */}
        {filing ? (
          <FileTaskForm
            roomUnits={sortedUnits}
            onCancel={() => setFiling(false)}
            onFiled={() => {
              setFiling(false);
              router.refresh();
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setFiling(true)}
            className="w-full sm:w-auto rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-3 text-base font-medium"
          >
            + Report a problem
          </button>
        )}
      </div>

      <div className="flex gap-2">
        {(["open", "done", "all"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-[44px] ${pillClass(filter === f)}`}
          >
            {f === "open" ? "Open" : f === "done" ? "Done" : "All"}
          </button>
        ))}
      </div>

      {/* The coral dot on a task is easy to misread as "urgent": it only means a room block is linked. */}
      <p className="text-xs text-cream/50 flex items-center gap-2">
        <span className="shrink-0 w-2 h-2 rounded-full bg-coral" aria-hidden="true" />
        The room is blocked (off sale) for this task today.
      </p>

      <div className="space-y-3">
        {visibleTasks.length === 0 && <p className="text-sm text-cream/50">No tasks here.</p>}
        {visibleTasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            unitLabel={unitLabelById.get(task.roomUnitId) ?? task.unitLabel}
            expanded={expandedId === task.id}
            onToggle={() => setExpandedId((id) => (id === task.id ? null : task.id))}
            canBlock={canBlock}
            canProgress={canProgress}
            onChanged={() => router.refresh()}
          />
        ))}
      </div>
    </div>
  );
}

function FileTaskForm({ roomUnits, onFiled, onCancel }: { roomUnits: RoomUnit[]; onFiled: () => void; onCancel: () => void }) {
  // No pre-selected room: defaulting to the first one (101) filed problems against 101 whenever
  // nobody remembered to change it.
  const [roomUnitId, setRoomUnitId] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const started = roomUnitId !== "" || description.trim() !== "" || photos.length > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!roomUnitId || !description.trim()) return;
    setSaving(true);
    setError(null);

    const result = await createMaintenanceTask(roomUnitId, description.trim(), photos);

    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDescription("");
    setPhotos([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onFiled();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 bg-ink2/40 border border-cream/10 rounded-xl p-5">
      <UnsavedEditsGuard dirty={started && !saving} />
      {confirmingCancel && (
        <ConfirmDialog
          eyebrow="Maintenance"
          title="Close without filing the task?"
          confirmLabel="Close without filing"
          backLabel="Keep writing"
          busy={false}
          error={null}
          onConfirm={onCancel}
          onBack={() => setConfirmingCancel(false)}
        >
          <p className="text-sm text-cream/60">What you typed and the photos you added will be lost.</p>
        </ConfirmDialog>
      )}
      <h2 className="font-display italic text-xl">Report a problem</h2>
      <div>
        <label htmlFor="maintenance-task-board-room" className="eyebrow text-cream/60 block mb-1">Room</label>
        <select
          id="maintenance-task-board-room"
          value={roomUnitId}
          onChange={(e) => setRoomUnitId(e.target.value)}
          required
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-3 text-base"
        >
          <option value="" disabled>
            Choose a room…
          </option>
          {sortUnitsByLabel(roomUnits).map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="maintenance-task-board-whats-wrong" className="eyebrow text-cream/60 block mb-1">What&rsquo;s wrong</label>
        <textarea
          id="maintenance-task-board-whats-wrong"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          rows={3}
          placeholder="e.g. AC is leaking onto the floor"
          className="w-full bg-transparent border border-cream/20 rounded-lg px-3 py-3 text-base placeholder:text-cream/30 focus:outline-none focus:border-coral"
        />
      </div>

      <div>
        <label className="eyebrow text-cream/60 block mb-1">Photos (optional)</label>
        <FilePickerButton
          inputRef={fileInputRef}
          accept="image/jpeg,image/png,image/webp"
          multiple
          label="Add photos"
          tone="quiet"
          selectedText={photos.length > 0 ? `${photos.length} ${photos.length === 1 ? "photo" : "photos"} added` : "No photos chosen"}
          onChange={(e) => {
            // A phone's camera gives one at a time: each pick adds to the ones before it. No `capture` on the field - with it
            // the phone opened the camera at once and a photo already taken could not be chosen.
            const picked = Array.from(e.target.files ?? []);
            setPhotos((before) => [...before, ...picked]);
            e.target.value = "";
          }}
        />
        {photos.length > 0 && (
          <ul className="mt-3 space-y-1">
            {photos.map((photo, i) => (
              <li key={`${i}-${photo.name}-${photo.lastModified}`} className="flex items-center justify-between gap-3 text-sm text-cream/70">
                <span className="min-w-0 truncate">
                  {i + 1}. {photo.name}
                </span>
                <button
                  type="button"
                  onClick={() => setPhotos((before) => before.filter((_, at) => at !== i))}
                  disabled={saving}
                  aria-label={`Remove photo ${i + 1}, ${photo.name}`}
                  className="shrink-0 min-h-11 px-2 text-xs text-cream/60 hover:text-coral underline underline-offset-4"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="text-sm text-coral">{error}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => (started ? setConfirmingCancel(true) : onCancel())}
          disabled={saving}
          className="flex-1 rounded-xl border border-cream/25 hover:border-cream/50 transition-colors py-4 text-base text-cream/80 disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || !roomUnitId || !description.trim()}
          className="flex-[2] rounded-xl bg-coral hover:bg-coraldeep transition-colors py-4 text-base font-medium disabled:opacity-60"
        >
          {saving ? "Filing…" : "File task"}
        </button>
      </div>
    </form>
  );
}

function TaskCard({
  task,
  unitLabel,
  expanded,
  onToggle,
  canBlock,
  canProgress,
  onChanged,
}: {
  task: MaintenanceTask;
  unitLabel: string;
  expanded: boolean;
  onToggle: () => void;
  canBlock: boolean;
  canProgress: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockResult, setBlockResult] = useState<MaintenanceTaskBlockResult | null>(null);
  const [blockForm, setBlockForm] = useState(false);

  const [confirmingDone, setConfirmingDone] = useState(false);
  const today = hotelDateKey(new Date());
  const block = taskBlockState(task, today);
  const blockAction = canBlock ? taskBlockAction(task, today) : null;

  async function handleStatusChange(status: MaintenanceTaskStatus) {
    if (status === "DONE") {
      setConfirmingDone(true);
      return;
    }
    await applyStatus(status);
  }

  async function applyStatus(status: MaintenanceTaskStatus): Promise<string | null> {
    setBusy(true);
    setError(null);
    const result = await updateMaintenanceTaskStatus(task.id, status);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return result.error;
    }
    onChanged();
    return null;
  }

  // Start stays in its place once the task is in progress (disabled, "Started"), rather than
  // disappearing: when it vanished, Mark done slid into the spot just tapped and a double tap
  // closed the task unseen. Mark done also asks first.
  const nextActions: { label: string; status: MaintenanceTaskStatus; disabled: boolean }[] = [];
  if (canProgress && (task.status === "OPEN" || task.status === "IN_PROGRESS")) {
    const started = task.status === "IN_PROGRESS";
    nextActions.push({ label: started ? "Started ✓" : "Start", status: "IN_PROGRESS", disabled: started });
    nextActions.push({ label: "Mark done", status: "DONE", disabled: false });
  }

  return (
    <div className="bg-ink2/40 border border-cream/10 rounded-xl overflow-hidden">
      {confirmingDone && (
        <ConfirmActionDialog
          eyebrow="Maintenance"
          title={`Mark "${task.description}" in ${unitLabel} as done?`}
          confirmLabel="Mark done"
          busyLabel="Saving…"
          action={() => applyStatus("DONE")}
          onDone={() => setConfirmingDone(false)}
          onBack={() => setConfirmingDone(false)}
        >
          {task.blockId && !block?.expiredOpen && <p className="text-sm text-cream/60 -mt-3">The room block linked to this task will be lifted.</p>}
        </ConfirmActionDialog>
      )}
      <button type="button" onClick={onToggle} className="w-full text-left px-4 py-4 flex items-center gap-3">
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_CLASS[task.status]}`}>
          {STATUS_LABEL[task.status]}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium truncate">{unitLabel}</span>
          <span className="block text-xs text-cream/50 truncate">{task.description}</span>
          <span className="block text-xs text-cream/40 mt-0.5">
            Reported {formatTimestampDate(task.createdAt)} · {taskOpenLabel(task.createdAt, task.closedAt, new Date())}
          </span>
        </span>
        {block?.active && <span className="shrink-0 w-2 h-2 rounded-full bg-coral" title={block.text} />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-4 border-t border-cream/10 pt-4">
          <p className="text-sm text-cream/80">{task.description}</p>
          {block && <p className={`text-sm ${block.active || block.expiredOpen ? "text-coral" : "text-cream/60"}`}>{block.text}</p>}

          {task.photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {task.photos.map((path) => (
                <a key={path} href={`/api/admin-proxy${path}`} target="_blank" rel="noreferrer" className="block aspect-square rounded-lg overflow-hidden">
                  <UploadedImage src={`/api/admin-proxy${path}`} alt="" className="w-full h-full object-cover" />
                </a>
              ))}
            </div>
          )}

          <p className="text-xs text-cream/40">
            Reported by {task.reportedByName || task.reportedByEmail} · {formatTimestamp(task.createdAt)}
            {task.closedAt && ` · Closed ${formatTimestamp(task.closedAt)}`}
          </p>

          {error && <p className="text-sm text-coral">{error}</p>}

          {blockResult?.blockResult.warning && (
            <div className="bg-amber-400/10 border border-amber-400/40 rounded-lg p-3 space-y-2">
              <p className="text-sm text-amber-400">{blockResult.blockResult.warning}</p>
              {[...blockResult.blockResult.affectedBookings, ...blockResult.blockResult.affectedUnassignedBookings].map((b) => (
                <p key={b.bookingId} className="text-xs text-cream/60">
                  {b.guestName} · {formatDateRange(b.checkIn, b.checkOut)}
                </p>
              ))}
            </div>
          )}

          {(nextActions.length > 0 || blockAction) && (
            <div className="flex flex-wrap gap-2">
              {nextActions.map((a) => (
                <button
                  key={a.status}
                  type="button"
                  disabled={busy || a.disabled}
                  onClick={() => handleStatusChange(a.status)}
                  className="rounded-xl border border-cream/25 hover:border-cream/50 transition-colors px-4 py-3 text-sm font-medium disabled:opacity-50"
                >
                  {busy ? "…" : a.label}
                </button>
              ))}
              {blockAction && (
                <button
                  type="button"
                  onClick={() => setBlockForm((v) => !v)}
                  className="rounded-xl border border-coral/40 text-coral hover:bg-coral/10 transition-colors px-4 py-3 text-sm font-medium"
                >
                  {blockForm ? "Cancel" : blockAction === "extend" ? "Extend the block" : "Block this room"}
                </button>
              )}
            </div>
          )}

          {blockForm && blockAction === "extend" && task.blockToDate && (
            <ExtendBlockForm
              taskId={task.id}
              blockToDate={task.blockToDate}
              onDone={(result) => {
                setBlockForm(false);
                setBlockResult(result);
                onChanged();
              }}
            />
          )}
          {blockForm && blockAction === "block" && (
            <BlockRoomForm
              taskId={task.id}
              onDone={(result) => {
                setBlockForm(false);
                setBlockResult(result);
                onChanged();
              }}
              onError={setError}
            />
          )}
        </div>
      )}
    </div>
  );
}

function BlockRoomForm({
  taskId,
  onDone,
  onError,
}: {
  taskId: string;
  onDone: (result: MaintenanceTaskBlockResult) => void;
  onError: (error: string) => void;
}) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reason, setReason] = useState("");
  // A block made from a maintenance task is an engineer's by default.
  const [responsibleFunction, setResponsibleFunction] = useState<BlockResponsibleFunction>("ENGINEER");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fromDate || !toDate || !reason.trim()) return;
    setSaving(true);
    onError("");

    const result = await addMaintenanceTaskBlock(taskId, { fromDate, toDate, reason: reason.trim(), responsibleFunction });

    setSaving(false);
    if (!result.ok) {
      onError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 bg-ink2/60 border border-cream/10 rounded-lg p-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="maintenance-task-board-from" className="eyebrow text-cream/60 block mb-1">From</label>
          <input
            id="maintenance-task-board-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-coral"
          />
        </div>
        <div>
          <label htmlFor="maintenance-task-board-best-guess-end-date" className="eyebrow text-cream/60 block mb-1">Best-guess end date</label>
          <input
            id="maintenance-task-board-best-guess-end-date"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-coral"
          />
        </div>
      </div>
      <div>
        <label htmlFor="maintenance-task-board-reason" className="eyebrow text-cream/60 block mb-1">Reason</label>
        <input
          id="maintenance-task-board-reason"
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. AC repair"
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm placeholder:text-cream/30 focus:outline-none focus:border-coral"
        />
      </div>
      <BlockFunctionSelect id={`block-function-${taskId}`} value={responsibleFunction} onChange={setResponsibleFunction} disabled={saving} />
      <button
        type="submit"
        disabled={saving || !fromDate || !toDate || !reason.trim()}
        className="w-full rounded-xl bg-coral hover:bg-coraldeep transition-colors py-3 text-sm font-medium disabled:opacity-60"
      >
        {saving ? "Blocking…" : "Block room"}
      </button>
    </form>
  );
}

function ExtendBlockForm({
  taskId,
  blockToDate,
  onDone,
}: {
  taskId: string;
  blockToDate: string;
  onDone: (result: MaintenanceTaskBlockResult) => void;
}) {
  const earliest = toDateKey(addDaysUTC(dateOnlyUTC(blockToDate), 1));
  const [toDate, setToDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!toDate) return;
    setSaving(true);
    setError(null);
    const result = await extendMaintenanceTaskBlock(taskId, toDate);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone(result.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 bg-ink2/60 border border-cream/10 rounded-lg p-4">
      <div>
        <label htmlFor={`extend-block-${taskId}`} className="eyebrow text-cream/60 block mb-1">Blocked until (that day included)</label>
        <input
          id={`extend-block-${taskId}`}
          type="date"
          min={earliest}
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="w-full bg-ink2 border border-cream/20 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-coral"
        />
      </div>
      <button
        type="submit"
        disabled={saving || !toDate}
        className="w-full rounded-xl bg-coral hover:bg-coraldeep transition-colors py-3 text-sm font-medium disabled:opacity-60"
      >
        {saving ? "Extending…" : "Extend the block"}
      </button>
      {error && <p className="text-sm text-coral">{error}</p>}
    </form>
  );
}
