import { backendJson } from "@/lib/backendServer";
import { requireRoleAtLeastOrFunction, hasRoleAtLeast } from "@/lib/rbac";
import MaintenanceTaskBoard from "@/components/admin/MaintenanceTaskBoard";
import type { MaintenanceTask, RoomUnit } from "@/lib/types";

export const metadata = { title: "Maintenance" };

// GET/POST /maintenance-tasks are WAITER+ or the ENGINEER function on the backend (whoever notices a
// problem on the floor should be able to report and see it), and so is this page and its nav link
// (lib/adminNav.ts). Only the specific actions below
// that the backend itself restricts (blocking a room, moving a task through its statuses) are
// hidden per-control inside MaintenanceTaskBoard, not by hiding the page.
export default async function MaintenancePage() {
  const user = await requireRoleAtLeastOrFunction("WAITER", "ENGINEER");

  const [tasks, roomUnits] = await Promise.all([
    backendJson<MaintenanceTask[]>("/maintenance-tasks", { auth: true }),
    backendJson<RoomUnit[]>("/room-units", { auth: true }),
  ]);

  const canBlock = hasRoleAtLeast(user.role, "MANAGER");
  const canProgress = canBlock || user.functions.includes("ENGINEER");

  return (
    <div>
      <p className="eyebrow text-sea mb-2">Maintenance</p>
      <h1 className="font-display italic text-3xl mb-8">Maintenance</h1>
      <MaintenanceTaskBoard initialTasks={tasks} roomUnits={roomUnits} canBlock={canBlock} canProgress={canProgress} />
    </div>
  );
}
