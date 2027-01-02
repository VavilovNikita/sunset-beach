"use client";

import NotesBadge from "@/components/admin/NotesBadge";
import { bookingStatusChip, bookingStatusLabel } from "@/lib/bookingStatusLabel";

import Link from "next/link";
import { useRouter } from "next/navigation";
import OwesBadge from "@/components/admin/OwesBadge";
import { isArrivalPassed, STAY_TOTAL_HINT, STAY_TOTAL_LABEL } from "@/lib/bookingList";
import { roomTypeSummary, roomUnitSummary } from "@/lib/bookingRooms";
import { formatDate, formatDateRange, formatTimestampDate } from "@/lib/formatDate";
import type { Booking, BookingSortField, SortDirection } from "@/lib/types";
import { formatBaht } from "@/lib/money";

// `wide`: on a phone the column is hidden and its value stands under the guest's name instead, so the dates, the
// status and the money fit the screen without scrolling sideways.
const COLUMNS: { label: string; sort: BookingSortField | null; hint?: string; wide?: boolean }[] = [
  { label: "Guest", sort: "GUEST_NAME" },
  { label: "Room", sort: "ROOM", wide: true },
  { label: "Assigned", sort: null, wide: true },
  { label: "Check-in", sort: "CHECK_IN", wide: true },
  { label: "Check-out", sort: "CHECK_OUT", wide: true },
  { label: STAY_TOTAL_LABEL, sort: "TOTAL_PRICE", hint: STAY_TOTAL_HINT, wide: true },
  { label: "Status", sort: "STATUS" },
  { label: "Booked", sort: "CREATED_AT", wide: true },
];

// One page of the Bookings list. Sorting is the server's (GET /bookings/search); a header is a
// plain link to the same list sorted by that column (sortHrefs, built by the page), so sorting
// survives a reload and a shared link. "Assigned" isn't sortable - a relocated booking has more
// than one room.
export default function BookingsTable({
  bookings,
  sort,
  dir,
  sortHrefs,
  todayKey,
  emptyMessage,
}: {
  bookings: Booking[];
  sort: BookingSortField | null;
  dir: SortDirection | null;
  sortHrefs: Record<BookingSortField, string>;
  // The hotel's date, for the "arrival date passed" flag (lib/bookingList.ts#isArrivalPassed).
  todayKey: string;
  emptyMessage: string;
}) {
  const router = useRouter();

  // A link/button inside the row handles its own click (and must keep working with middle-click,
  // Cmd/Ctrl-click, and keyboard nav) - only a click that lands on plain row content opens the
  // booking. A non-empty selection means the user was dragging to select text, not clicking.
  function handleRowClick(e: React.MouseEvent<HTMLTableRowElement>, bookingId: string) {
    if (e.target instanceof Element && e.target.closest("a, button")) return;
    if ((window.getSelection()?.toString().length ?? 0) > 0) return;
    router.push(`/admin/bookings/${bookingId}`);
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-cream/40 eyebrow border-b border-cream/10">
            {COLUMNS.map((col) => (
              <th
                key={col.label}
                className={`py-2 pr-4 whitespace-nowrap ${col.wide ? "hidden xl:table-cell" : ""}`}
                title={col.hint}
                aria-sort={col.sort && col.sort === sort ? (dir === "ASC" ? "ascending" : "descending") : undefined}
              >
                {col.sort ? (
                  <Link
                    href={sortHrefs[col.sort]}
                    className={`hover:text-cream transition-colors ${col.sort === sort ? "text-cream" : ""}`}
                    title={col.hint ?? `Sort by ${col.label.toLowerCase()}`}
                  >
                    {col.label}
                    <span className="ml-1">{col.sort === sort ? (dir === "ASC" ? "▲" : "▼") : ""}</span>
                  </Link>
                ) : (
                  col.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bookings.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length} className="py-6 text-cream/50">
                {emptyMessage}
              </td>
            </tr>
          )}
          {bookings.map((b) => {
            const units = roomUnitSummary(b);
            const arrivalPassed = isArrivalPassed(b, todayKey);
            return (
              <tr
                key={b.id}
                onClick={(e) => handleRowClick(e, b.id)}
                className="border-b border-cream/5 hover:bg-cream/5 cursor-pointer"
              >
                <td className="py-3 pr-4">
                  <Link href={`/admin/bookings/${b.id}`} className="text-cream hover:text-coral transition-colors">
                    {b.guestName}
                  </Link>
                  <p className="text-xs text-cream/40">
                    {b.guestEmail || b.guest?.email || ""}
                    {b.externalReference && <span className="block">SiteMinder {b.externalReference}</span>}
                  </p>
                  <p className="xl:hidden mt-1 text-xs text-cream/70">
                    {formatDateRange(b.checkIn, b.checkOut)}
                    <span className="block">{units ?? <span className="text-amber-400">No room assigned</span>} · {formatBaht(b.totalPrice)}</span>
                  </p>
                </td>
                <td className="hidden xl:table-cell py-3 pr-4 text-cream/70">{roomTypeSummary(b)}</td>
                <td className="hidden xl:table-cell py-3 pr-4">
                  {units ? (
                    <span className="text-cream/70">{units}</span>
                  ) : (
                    <span className="rounded-full px-2.5 py-1 text-xs bg-amber-400/15 text-amber-400">Unassigned</span>
                  )}
                </td>
                <td className="hidden xl:table-cell py-3 pr-4 text-cream/70 whitespace-nowrap">{formatDate(b.checkIn)}</td>
                <td className="hidden xl:table-cell py-3 pr-4 text-cream/70 whitespace-nowrap">{formatDate(b.checkOut)}</td>
                <td className="hidden xl:table-cell py-3 pr-4 text-cream/70">{formatBaht(b.totalPrice)}</td>
                <td className="py-3 pr-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs ${bookingStatusChip(b.status)}`}>{bookingStatusLabel(b.status)}</span>
                    <NotesBadge notes={b.notes} />
                    {arrivalPassed && (
                      // Amber with a dashed outline (shape, not a new colour - the palette is full):
                      // attention, not urgent. A probable no-show nobody has handled yet.
                      <span
                        className="rounded-full px-2.5 py-1 text-xs border border-dashed border-amber-400/60 text-amber-400"
                        title="The arrival date has passed and the guest was never checked in. Check them in or mark a no-show."
                      >
                        Arrival passed
                      </span>
                    )}
                    {b.occupancyStatus === "NO_SHOW" && (
                      // The guest was marked as not arrived (a label - the dates and price are unchanged). Without
                      // this a no-show read as an ordinary NEW booking. A dotted outline, like "Arrival passed":
                      // the palette is full, so the state is told by shape.
                      <span
                        className="rounded-full px-2.5 py-1 text-xs border border-dotted border-cream/50 text-cream/80"
                        title="The guest never arrived and was marked a no-show. The booking's dates and price are unchanged."
                      >
                        No-show
                      </span>
                    )}
                    {/* Any status: the balance is the server's (Booking.balanceDue), not a PAID-only hint. */}
                    <OwesBadge balanceDue={b.balanceDue} owes={b.owes} settlement={b.settlement} status={b.status} creditBalance={b.creditBalance} />
                  </div>
                </td>
                <td className="hidden xl:table-cell py-3 pr-4 text-cream/40 text-xs whitespace-nowrap">{formatTimestampDate(b.createdAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
