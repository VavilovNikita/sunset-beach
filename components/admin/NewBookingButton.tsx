"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import BookingCreateFromGridModal from "@/components/admin/BookingCreateFromGridModal";
import { addDaysUTC, parseDateKey, toDateKey } from "@/lib/bookings";
import { hotelDateKey } from "@/lib/hotelDate";

// "New booking" on Today, Bookings and the calendar: the calendar's own form with the room type and the dates to
// choose, tonight by default (hotel date). CASHIER+, like those pages.
export default function NewBookingButton({ canSetPrice }: { /** MANAGER+ */ canSetPrice: boolean }) {
  const router = useRouter();
  const [dates, setDates] = useState<{ checkIn: string; checkOut: string } | null>(null);

  function open() {
    const today = hotelDateKey(new Date());
    setDates({ checkIn: today, checkOut: toDateKey(addDaysUTC(parseDateKey(today), 1)) });
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium shrink-0"
      >
        New booking
      </button>
      {dates && (
        <BookingCreateFromGridModal
          checkIn={dates.checkIn}
          checkOut={dates.checkOut}
          canSetPrice={canSetPrice}
          onClose={() => setDates(null)}
          onCreated={() => {
            setDates(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
