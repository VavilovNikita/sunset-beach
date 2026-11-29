"use client";

import { useState } from "react";
import Link from "next/link";
import { rearrangeAndExtend } from "@/lib/bookingScheduleClient";
import { rearrangeInput } from "@/lib/rearrange";
import type { BookingScheduleInput, BookingScheduleQuote } from "@/lib/types";

// Under a refused extension: the server's line for every booking in the way, a link for those a person must deal with,
// and - when the server offers it - the one button that moves the others and extends. Nothing is worded here.
export default function ExtensionBlockers({
  bookingId,
  input,
  quote,
  onDone,
  onRefused,
}: {
  bookingId: string;
  input: BookingScheduleInput;
  quote: BookingScheduleQuote;
  onDone: () => void;
  /** The server refused the plan (the rooms moved on): the caller shows its sentence and drops this quote. */
  onRefused: (error: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const request = rearrangeInput(input, quote);
  if (!quote.blockers?.length) return null;

  async function apply() {
    if (!request) return;
    setBusy(true);
    const result = await rearrangeAndExtend(bookingId, request);
    setBusy(false);
    if (!result.ok) {
      onRefused(result.error);
      return;
    }
    onDone();
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {quote.blockers.map((blocker) => (
          <li key={blocker.segmentId} className="text-xs text-cream">
            {blocker.text}
            {blocker.action === "OPEN_BOOKING" && (
              <>
                {" · "}
                <Link href={`/admin/bookings/${blocker.bookingId}`} className="text-sea hover:text-coral underline underline-offset-2">
                  Open booking
                </Link>
              </>
            )}
          </li>
        ))}
      </ul>
      {request && (
        <button
          type="button"
          onClick={apply}
          disabled={busy}
          className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-4 py-2 text-xs font-medium disabled:opacity-60"
        >
          {busy ? "Saving…" : "Rearrange and extend"}
        </button>
      )}
    </div>
  );
}
