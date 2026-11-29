import Link from "next/link";
import { roomConflictHref } from "@/lib/roomConflicts";
import type { RoomConflict } from "@/lib/types";

// "Room conflicts today" at the top of the Today board - the server's list; nothing when it is empty.
export default function RoomConflictsBlock({ conflicts }: { conflicts: RoomConflict[] }) {
  if (conflicts.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
      <p className="eyebrow text-amber-400 mb-2">Room conflicts today</p>
      <ul className="space-y-1">
        {conflicts.map((conflict) => (
          <li key={`${conflict.kind}-${conflict.bookingId}-${conflict.text}`} className="text-sm">
            <span className={conflict.informational ? "text-cream/50" : "text-cream"}>{conflict.text}</span>{" "}
            <Link
              href={roomConflictHref(conflict)}
              className={`underline underline-offset-2 transition-colors hover:text-coral ${conflict.informational ? "text-cream/50" : "text-sea"}`}
            >
              Open booking
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
