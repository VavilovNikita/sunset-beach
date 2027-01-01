import { formatDate, formatDateRange } from "@/lib/formatDate";
import type { MaintenanceTask } from "@/lib/types";

// Where the room block linked to a maintenance task stands on `today` (the hotel's day; both ends of a block are
// inclusive). The link stays after the block has run out, so the link alone never means "the room is off sale".
export function taskBlockState(
  task: Pick<MaintenanceTask, "status" | "blockFromDate" | "blockToDate">,
  today: string
): { active: boolean; expiredOpen: boolean; text: string } | null {
  if (!task.blockFromDate || !task.blockToDate) return null;
  const open = task.status !== "DONE";
  if (task.blockToDate < today) {
    return {
      active: false,
      expiredOpen: open,
      text: open
        ? `The block ended ${formatDate(task.blockToDate)} — the room is back on sale and this is still open.`
        : `The room was blocked ${formatDateRange(task.blockFromDate, task.blockToDate)}.`,
    };
  }
  if (task.blockFromDate > today) {
    return { active: false, expiredOpen: false, text: `The room will be blocked ${formatDateRange(task.blockFromDate, task.blockToDate)}.` };
  }
  return { active: true, expiredOpen: false, text: `The room is blocked until ${formatDate(task.blockToDate)}, that day included.` };
}

// What a manager may do about the room's block from the task, the server's rule too: a finished task blocks nothing (it
// would never be lifted), one block at a time, and a block that has run out is replaced, not stretched.
export function taskBlockAction(
  task: Pick<MaintenanceTask, "status" | "blockId" | "blockFromDate" | "blockToDate">,
  today: string
): "block" | "extend" | null {
  if (task.status === "DONE") return null;
  if (!task.blockId || taskBlockState(task, today)?.expiredOpen) return "block";
  return "extend";
}
