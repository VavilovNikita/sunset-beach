"use client";

import { useState } from "react";
import Link from "next/link";
import { PUBLIC_PROXY_URL } from "@/lib/backend";
import { bookingNumber } from "@/lib/bookingNumber";
import {
  DEFAULT_ADULTS,
  bookingRequestBody,
  clampAdults,
  clampChildren,
  guestFormDefaults,
  maxChildren,
  type BookingGuestPrefill,
} from "@/lib/bookingGuestForm";
import { BOOKING_ANSWER_LOST, REQUEST_KEY_HEADER, createRequestKeys, sendOnce } from "@/lib/guestRequest";
import { requestJson } from "@/lib/requestJson";

const keys = createRequestKeys();

export default function BookingGuestForm({
  roomId,
  checkIn,
  checkOut,
  disabled = false,
  guestAccount = null,
  capacity,
}: {
  roomId: string;
  checkIn: string;
  checkOut: string;
  disabled?: boolean;
  guestAccount?: BookingGuestPrefill | null;
  // Room.capacity - the most guests (adults + children) the room takes; the server refuses a public booking over it.
  capacity: number;
}) {
  const defaults = guestFormDefaults(guestAccount);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  // The text as typed: a figure corrected on every key could not be cleared and retyped on a phone. It is brought within
  // the room's limits when the field is left.
  const [adultsText, setAdultsText] = useState(String(DEFAULT_ADULTS));
  const [childrenText, setChildrenText] = useState("0");
  const adults = clampAdults(Number(adultsText), capacity);

  function settleParty() {
    setAdultsText(String(adults));
    setChildrenText(String(clampChildren(Number(childrenText), capacity, adults)));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setError(null);

    const formData = new FormData(e.currentTarget);
    const body = JSON.stringify(bookingRequestBody(roomId, checkIn, checkOut, formData));
    const result = await sendOnce(
      keys,
      body,
      (key) =>
        requestJson<{ id: string }>(
          `${PUBLIC_PROXY_URL}/bookings`,
          { method: "POST", headers: { "Content-Type": "application/json", [REQUEST_KEY_HEADER]: key }, body },
          "Something went wrong. Please try again."
        ),
      BOOKING_ANSWER_LOST
    );
    if (!result.ok) {
      setStatus("error");
      // The server's own reason (party over the room's capacity, dates taken, ...) - the generic line only when it sent
      // none.
      setError(result.error);
      return;
    }

    setBookingId(result.data.id);
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <div className="bg-ink2/40 border border-cream/10 rounded-xl p-6 text-center">
        <p className="font-display italic text-xl text-coral mb-2">Request received</p>
        <p className="text-cream/70 text-sm">
          Thank you — your booking request ({bookingId && bookingNumber(bookingId)}) has been sent to our team. We&rsquo;ll confirm
          availability and follow up by email shortly. Nothing has been charged.
        </p>
      </div>
    );
  }

  const FIELD = "w-full bg-transparent border-b border-cream/25 py-2 text-cream placeholder:text-cream/30 focus:outline-none focus:border-coral";
  const LABEL = "eyebrow text-cream/60 block mb-1";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="guestName" className={LABEL}>Your name</label>
        <input id="guestName" type="text" name="guestName" defaultValue={defaults.guestName} autoComplete="name" minLength={2} required className={FIELD} />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="guestEmail" className={LABEL}>Email</label>
          <input id="guestEmail" type="email" name="guestEmail" defaultValue={defaults.guestEmail} autoComplete="email" required className={FIELD} />
        </div>
        <div>
          <label htmlFor="guestPhone" className={LABEL}>Phone <span className="text-coral" aria-hidden="true">*</span></label>
          <input id="guestPhone" type="tel" name="guestPhone" autoComplete="tel" placeholder="+66 …" minLength={5} required className={FIELD} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="adults" className={LABEL}>Adults</label>
          <input
            id="adults"
            type="number"
            name="adults"
            min={1}
            max={Math.max(1, capacity)}
            step={1}
            required
            value={adultsText}
            onChange={(e) => setAdultsText(e.target.value)}
            onBlur={settleParty}
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor="children" className={LABEL}>Children</label>
          <input
            id="children"
            type="number"
            name="children"
            min={0}
            max={maxChildren(capacity, adults)}
            step={1}
            value={childrenText}
            onChange={(e) => setChildrenText(e.target.value)}
            onBlur={settleParty}
            className={FIELD}
          />
        </div>
      </div>
      <p className="text-xs text-cream/40">This room sleeps up to {capacity} {capacity === 1 ? "guest" : "guests"} in total.</p>

      <label className="flex items-start gap-3 text-sm text-cream/70">
        <input type="checkbox" required className="mt-0.5 h-4 w-4 accent-coral" />
        <span>
          I have read and accept the{" "}
          <Link href="/terms" target="_blank" className="underline underline-offset-4 hover:text-cream">
            terms &amp; conditions
          </Link>
          .
        </span>
      </label>

      {status === "error" && (
        <p className="text-sm text-coral">
          {error}{" "}
          <Link href="/booking" className="underline underline-offset-4">
            Back to search
          </Link>
        </p>
      )}

      <p className="text-sm text-cream/60">
        This is a request: nothing is charged now. Our team checks it and confirms your booking by email.
      </p>

      <button
        type="submit"
        disabled={disabled || status === "sending"}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-6 py-2.5 text-sm font-medium disabled:opacity-60"
      >
        {status === "sending" ? "Sending…" : "Request booking"}
      </button>
    </form>
  );
}
