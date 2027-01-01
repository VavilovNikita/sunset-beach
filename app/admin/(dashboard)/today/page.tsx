import { backendJson } from "@/lib/backendServer";
import { hasRoleAtLeast, requireRoleAtLeast } from "@/lib/rbac";
import NewBookingButton from "@/components/admin/NewBookingButton";
import TodayBoardView from "@/components/admin/TodayBoardView";
import type { TodayBoard } from "@/lib/types";

export const metadata = { title: "Today" };

// CASHIER's post-login landing (see lib/staffLanding.ts's ROLE_LANDING) - the front desk's
// most-opened screen: who's arriving, who's leaving, who's already here, and what on each row
// still needs doing (no room assigned, room not clean, balance still owed). GET /bookings/today
// is CASHIER+ on the backend, matching every other front-desk read in this app.
export default async function TodayPage() {
  const user = await requireRoleAtLeast("CASHIER");

  const board = await backendJson<TodayBoard>("/bookings/today", { auth: true });

  return (
    <div>
      <p className="eyebrow text-sea mb-2">Front desk</p>
      <div className="flex items-center justify-between gap-4 flex-wrap mb-8">
        <h1 className="font-display italic text-3xl">Today</h1>
        <NewBookingButton canSetPrice={hasRoleAtLeast(user.role, "MANAGER")} />
      </div>
      <TodayBoardView initialBoard={board} />
    </div>
  );
}
