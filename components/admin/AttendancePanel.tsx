"use client";

import { useScrollToToday } from "@/lib/useScrollToToday";
import { Fragment, useEffect, useState } from "react";
import { getAttendanceSummary } from "@/lib/rosterClient";
import type { AttendanceDaySummary, RosterEmployee } from "@/lib/types";
import { attendanceCell, totalWorkedMinutes, type AttendanceCellTone } from "@/lib/attendanceMatrix";
import { groupByStaffArea } from "@/lib/rosterGrid";
import { hotelDateKey } from "@/lib/hotelDate";
import { formatDate } from "@/lib/formatDate";
import AttendanceDayEditor from "@/components/admin/AttendanceDayEditor";
import StaffAreaHeaderRow from "@/components/admin/StaffAreaHeaderRow";

function minutesToHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${m ? ` ${m}m` : ""}`;
}

// Every day column is the width of its widest ordinary cell, "07:01–16:05" with its padding, whether or not the day
// has punches yet. A minimum, so a wider line is never cut. Print keeps the narrow minimum: paper has no sideways
// scroll, and equal wide columns would push more days off the page.
const DAY_WIDTH = "min-w-[5.5rem] print:min-w-[3.25rem]";

const TONE_CLASS: Record<AttendanceCellTone, string> = {
  empty: "",
  ok: "text-cream/80",
  incomplete: "text-coral font-medium",
  missed: "text-coral italic",
};

// Every employee at once: rows are people, grouped by department as on the Grid, columns are days of the
// month, a cell holds that day's punches (paired at read time - see AttendanceDaySummary's own
// description). The month is the page's (its address and Prev/Next) and the people are that month's from
// GET /roster - the same list as the Grid and the export, someone since deactivated greyed out. The page
// keys this component by month, so one month's figures are never shown under another. One summary request
// per employee, in parallel; one person failing to load is shown on their own row and doesn't blank the
// table. Click a cell to correct that day (AttendanceDayEditor): the old punches are voided and kept as
// history, never deleted. "Today" is the hotel's (Asia/Bangkok), not this device's.
//
// `readOnly` (the HR director, who may read the summary but not correct a day): a cell shows the day and does not open
// the editor.
export default function AttendancePanel({
  year,
  month,
  employees,
  readOnly = false,
}: {
  year: number;
  month: number;
  employees: RosterEmployee[];
  readOnly?: boolean;
}) {
  const [editing, setEditing] = useState<{ employeeUserId: string; employeeName: string; date: string } | null>(null);
  const [summaries, setSummaries] = useState<Record<string, AttendanceDaySummary[]>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const today = hotelDateKey(new Date());
  const scrollRef = useScrollToToday(`${year}-${month}`);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  function reload() {
    let cancelled = false;
    setLoading(true);
    Promise.all(employees.map((emp) => getAttendanceSummary(emp.id, year, month).then((result) => [emp.id, result] as const))).then((results) => {
      if (cancelled) return;
      const data: Record<string, AttendanceDaySummary[]> = {};
      const errors: Record<string, string> = {};
      for (const [id, result] of results) {
        if (result.ok) data[id] = result.data;
        else errors[id] = result.error;
      }
      setSummaries(data);
      setRowErrors(errors);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }

  useEffect(reload, [year, month, employees]);

  return (
    <div>
      {loading && <p className="text-cream/50 text-sm mb-2">Loading…</p>}

      <div ref={scrollRef} className="overflow-auto max-h-[calc(100vh-16rem)] min-h-[16rem] print:max-h-none mb-2">
        <table className="text-xs border-collapse">
          <thead>
            <tr className="text-cream/40">
              <th className="sticky top-0 left-0 z-30 bg-ink text-left py-2 px-3 font-normal eyebrow">Employee</th>
              {Array.from({ length: daysInMonth }, (_, i) => {
                const key = `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                const weekday = new Date(Date.UTC(year, month - 1, i + 1)).getUTCDay();
                return (
                  <th key={key} data-today={key === today || undefined} className={`sticky top-0 z-20 ${DAY_WIDTH} px-1.5 py-2 text-center font-normal tabular-nums bg-ink ${key === today ? "text-sea" : ""} ${weekday === 0 || weekday === 6 ? "shadow-[inset_0_0_0_999px_rgba(255,255,255,0.05)]" : ""}`}>
                    {i + 1}
                    <div className="text-[10px]">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][weekday]}</div>
                  </th>
                );
              })}
              <th className="sticky top-0 z-20 bg-ink px-2 py-2 text-right font-normal eyebrow">Total</th>
            </tr>
          </thead>
          <tbody>
            {groupByStaffArea(employees).map((group) => (
              <Fragment key={group.area ?? "none"}>
                <StaffAreaHeaderRow area={group.area} colSpan={daysInMonth + 2} />
                {group.employees.map((emp) => {
                  const days = summaries[emp.id];
                  const byDate = new Map((days ?? []).map((d) => [d.date, d]));
                  return (
                    <tr key={emp.id} className={`border-t border-cream/10 align-top ${emp.active ? "" : "opacity-60"}`}>
                      <td className="sticky left-0 z-10 bg-ink py-1.5 px-3 whitespace-nowrap text-sm" title={emp.active ? undefined : "Deactivated"}>
                        {emp.name}
                        {!emp.active && <span className="ml-1.5 text-xs italic text-cream/50">(deactivated)</span>}
                      </td>
                      {rowErrors[emp.id] ? (
                        <td colSpan={daysInMonth + 1} className="py-1.5 text-coral">
                          {rowErrors[emp.id]}
                        </td>
                      ) : (
                        <>
                          {Array.from({ length: daysInMonth }, (_, i) => {
                            const key = `${year}-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                            const cell = attendanceCell(byDate.get(key));
                            return (
                              // The width is on the cell itself too: days after today render no content.
                              <td key={key} className={`${DAY_WIDTH} p-0 text-center tabular-nums whitespace-nowrap ${TONE_CLASS[cell.tone]}`}>
                                {key <= today && readOnly ? (
                                  <div className={`${DAY_WIDTH} px-1.5 py-1.5 min-h-[2rem]`}>
                                    {cell.lines.map((line, n) => (
                                      <div key={n}>{line}</div>
                                    ))}
                                  </div>
                                ) : key <= today ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditing({ employeeUserId: emp.id, employeeName: emp.name, date: key })}
                                    // tabular-nums again: a button does not inherit it, and proportional digits differ in width.
                                    className={`block w-full ${DAY_WIDTH} px-1.5 py-1.5 tabular-nums hover:bg-cream/10 min-h-[2rem]`}
                                    title={`Correct ${emp.name}, ${formatDate(key)}`}
                                  >
                                    {cell.lines.map((line, n) => (
                                      <div key={n}>{line}</div>
                                    ))}
                                  </button>
                                ) : null}
                              </td>
                            );
                          })}
                          <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{days ? minutesToHours(totalWorkedMinutes(days)) : "—"}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-cream/40 mb-6">
        {readOnly ? "Read only. " : "Click a day to correct it - the old punches stay in its history. "}Time in – out per day; a clock-out after midnight is on the day the shift began. <span className="text-coral">–?</span> clock-out missing, <span className="text-coral italic">missed</span> scheduled but no punches. Today and future days are never flagged.
      </p>

      {editing && !readOnly && (
        <AttendanceDayEditor
          employeeUserId={editing.employeeUserId}
          employeeName={editing.employeeName}
          date={editing.date}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </div>
  );
}
