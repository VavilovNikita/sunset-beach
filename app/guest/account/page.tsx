import { formatDateRange } from "@/lib/formatDate";
import { formatBaht } from "@/lib/money";
import Link from "next/link";
import { requireGuestSessionAccount } from "@/lib/guestRbac";
import { guestBackendJson } from "@/lib/guestBackendServer";
import type { GuestBooking } from "@/lib/guestSession";
import { bookingNumber } from "@/lib/bookingNumber";
import { GUEST_STATUS_LABEL, guestPartyText, guestStatusMeaning } from "@/lib/guestBookingText";
import { HOTEL_EMAIL, HOTEL_PHONE, HOTEL_PHONE_HREF } from "@/lib/hotelContact";
import GuestChangePasswordForm from "@/components/GuestChangePasswordForm";
import GuestSignOutButton from "@/components/GuestSignOutButton";

export const metadata = { title: "My bookings and account — The Sunset Beach Resort & Spa" };

export default async function GuestAccountPage() {
  const account = await requireGuestSessionAccount();
  // Computed at read time from a plain email match, not a stored link (see GET /guest/bookings's
  // own description) - this account's history is already complete the moment its email verifies,
  // no matter how many stays it covers or when they happened.
  const bookings = await guestBackendJson<GuestBooking[]>("/guest/bookings");
  // UI convenience only - the actual gate lives on the backend and is re-checked on every
  // /guest/orders write (see GuestRoomServiceClient's own comment).
  const canOrderRoomService = bookings.some((b) => b.occupancyStatus === "CHECKED_IN");

  return (
    <div className="min-h-screen px-6 py-12">
      <div className="max-w-2xl mx-auto">
        <Link href="/" className="text-sm text-cream/50 hover:text-cream/80 transition-colors">
          ← The Sunset Beach
        </Link>
        <div className="flex items-center justify-between mb-8 mt-6">
          <div>
            <p className="eyebrow text-sea mb-2">Guest account</p>
            <h1 className="font-display italic text-3xl">{account.name ?? account.email}</h1>
            <p className="text-sm text-cream/50 mt-1">{account.email}</p>
          </div>
          <GuestSignOutButton />
        </div>

        {canOrderRoomService && (
          <div className="mb-10 space-y-3">
            <Link
              href="/guest/room-service"
              className="block rounded-xl bg-coral hover:bg-coraldeep transition-colors px-5 py-4 text-center font-medium"
            >
              Order room service
            </Link>
            {/* The gym is bookable once checked in - the same condition as room service; the server re-checks it. */}
            <Link
              href="/guest/gym"
              className="block rounded-xl border border-cream/25 hover:border-coral transition-colors px-5 py-4 text-center font-medium"
            >
              Book the gym
            </Link>
          </div>
        )}

        <section className="mb-10">
          <h2 className="eyebrow text-cream/60 mb-4">Your bookings</h2>
          {bookings.length === 0 ? (
            <p className="text-cream/50 bg-ink2/40 border border-cream/10 rounded-xl p-6">No bookings yet under this email.</p>
          ) : (
            <ul className="space-y-3">
              {bookings.map((booking) => (
                <li key={booking.id} className="bg-ink2/60 border border-cream/10 rounded-xl p-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                  <div>
                    <p className="font-medium">
                      {booking.roomName}
                      {booking.occupancyStatus === "CHECKED_IN" && booking.roomLabel && ` · Room ${booking.roomLabel}`}
                    </p>
                    <p className="text-sm text-cream/50">
                      {formatDateRange(booking.checkIn, booking.checkOut)}
                    </p>
                    <p className="text-sm text-cream/50">{guestPartyText(booking.adults, booking.children)}</p>
                    <p className="text-sm text-cream/50">Booking {bookingNumber(booking.id)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm">{GUEST_STATUS_LABEL[booking.status]}</p>
                    <p className="text-sm text-cream/50">{formatBaht(booking.totalPrice)}</p>
                  </div>
                  {booking.balanceDue !== undefined && (
                    <p className="basis-full text-sm text-cream/80">
                      {Number(booking.balanceDue) > 0
                        ? `To pay: ${formatBaht(booking.balanceDue)}, with everything charged to your room. The front desk has the details.`
                        : "Everything so far is paid."}
                    </p>
                  )}
                  {guestStatusMeaning(booking.status, booking.occupancyStatus) && (
                    <p className="basis-full text-sm text-cream/60">{guestStatusMeaning(booking.status, booking.occupancyStatus)}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm text-cream/60">
            To change or cancel a booking, call{" "}
            <a href={HOTEL_PHONE_HREF} className="text-coral underline underline-offset-4">
              {HOTEL_PHONE}
            </a>{" "}
            or write to{" "}
            <a href={`mailto:${HOTEL_EMAIL}`} className="text-coral underline underline-offset-4">
              {HOTEL_EMAIL}
            </a>{" "}
            with the booking number.
          </p>
        </section>

        <section>
          <h2 className="eyebrow text-cream/60 mb-4">Change password</h2>
          <GuestChangePasswordForm />
        </section>
      </div>
    </div>
  );
}
