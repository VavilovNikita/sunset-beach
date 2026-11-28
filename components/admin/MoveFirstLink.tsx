"use client";

import Link from "next/link";
import { MOVE_FIRST, moveFirstHref, openMoveFormOnScreen, type MoveFirstTarget } from "@/lib/moveFirst";

// Under the server's "Move this guest ... first, then extend." - the sentence is the server's, this is only the way to
// the form it names. See lib/moveFirst.ts.
export default function MoveFirstLink({ bookingId, target }: { bookingId: string; target: MoveFirstTarget }) {
  return (
    <Link
      href={moveFirstHref(bookingId, target)}
      onClick={(e) => {
        if (openMoveFormOnScreen(bookingId, target, window)) e.preventDefault();
      }}
      className="inline-block text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
    >
      {MOVE_FIRST[target].linkText}
    </Link>
  );
}
