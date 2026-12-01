import { staffAreaLabel } from "@/lib/rosterGrid";
import type { StaffArea } from "@/lib/types";

// The department heading inside a month table (Roster's Grid and Attendance). The label, not the cell, is
// sticky: a cell spanning the whole row is already as wide as its containing block, so `sticky` on the <td>
// itself has no room to move and scrolls away. Pinning the inner span keeps the department name in view
// alongside the sticky employee-name column.
export default function StaffAreaHeaderRow({ area, colSpan }: { area: StaffArea | null; colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="bg-ink2/60 py-1 eyebrow text-cream/50">
        <span className="sticky left-0 inline-block px-3">{staffAreaLabel(area)}</span>
      </td>
    </tr>
  );
}
