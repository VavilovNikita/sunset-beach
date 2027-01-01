import Link from "next/link";
import { formatDateRange, formatTimestamp } from "@/lib/formatDate";
import { formatPartySize } from "@/lib/bookingPurpose";
import type { WebBookingRequest } from "@/lib/types";

// Booking requests from the website that nobody has answered (the server's list, oldest first); nothing when there are
// none. Each is answered on its own page: Confirmed or Cancelled there takes it off this list.
export default function WebRequestsBlock({ requests }: { requests: WebBookingRequest[] }) {
  if (requests.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
      <p className="eyebrow text-amber-400 mb-1">Web requests to answer ({requests.length})</p>
      <p className="text-xs text-cream/50 mb-2">Open the booking and set it to Confirmed, or cancel it. Unanswered requests are cancelled automatically.</p>
      <ul className="space-y-2">{requests.slice(0, SHOWN).map(line)}</ul>
      {requests.length > SHOWN && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-sea hover:text-coral transition-colors">Show {requests.length - SHOWN} more</summary>
          <ul className="space-y-2 mt-3">{requests.slice(SHOWN).map(line)}</ul>
        </details>
      )}
    </div>
  );
}

// The ones cancelled soonest; a long list would push today's arrivals off the screen.
const SHOWN = 5;

function line(r: WebBookingRequest) {
  return (
    <li key={r.bookingId} className="text-sm">
      <Link href={`/admin/bookings/${r.bookingId}`} className="text-cream hover:text-coral transition-colors font-medium">
        {r.guestName}
      </Link>{" "}
      <span className="text-cream/70">
        {r.roomName} · {formatDateRange(r.checkIn, r.checkOut)} · {formatPartySize(r.adults, r.children)}
      </span>
      <span className="block text-xs text-cream/50">
        Asked {formatTimestamp(r.requestedAt)} · <span className="text-amber-400">cancelled automatically from {formatTimestamp(r.cancelsAt)}</span>
      </span>
    </li>
  );
}
