"use client";

import Link from "next/link";
import { openRelocationOnScreen, relocateHref } from "@/lib/relocateStay";

// Under the server's "Move this guest to another room first (Relocate), then extend." - the sentence is the server's,
// this is only the way there. See lib/relocateStay.ts.
export default function RelocateFirstLink({ bookingId }: { bookingId: string }) {
  return (
    <Link
      href={relocateHref(bookingId)}
      onClick={(e) => {
        if (openRelocationOnScreen(bookingId, window)) e.preventDefault();
      }}
      className="inline-block text-xs text-sea hover:text-coral transition-colors underline underline-offset-4"
    >
      Relocate this guest
    </Link>
  );
}
