"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { listenForRoomMove } from "@/lib/roomMoveNote";

// "Moved from today; earlier nights stay in Room X" after a room picker's save (lib/roomMoveNote.ts). One per admin
// layout, over any panel or dialog; it stays until dismissed or the page is left. The words are the server's.
export default function RoomMoveNotice() {
  const pathname = usePathname();
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => listenForRoomMove(setNote), []);
  useEffect(() => setNote(null), [pathname]);

  return (
    // Always present, so a screen reader hears the sentence when it arrives.
    <div role="status" className="fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4 pointer-events-none print:hidden">
      {note && (
        <div className="pointer-events-auto flex items-start gap-3 max-w-md rounded-xl border border-sea/50 bg-ink2 px-4 py-3 text-sm text-cream shadow-lg">
          <p>{note}</p>
          <button
            type="button"
            onClick={() => setNote(null)}
            className="shrink-0 text-cream/60 hover:text-cream transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
