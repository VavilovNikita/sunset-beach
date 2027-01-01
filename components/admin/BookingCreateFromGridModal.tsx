"use client";

import { closeOnBackdrop } from "@/lib/backdrop";
import { fetchAvailability } from "@/lib/availabilityClient";
import { busyUnits, monthsOfRange } from "@/lib/relocationUnits";
import { sortRoomsByName, sortUnitsByLabel } from "@/lib/sortRooms";
import { hotelDateKey } from "@/lib/hotelDate";
import { earliestArrival } from "@/lib/stayChange";
import MoneyField from "@/components/MoneyField";
import { moneyProblem } from "@/lib/moneyInput";
import { bookingStatusLabel } from "@/lib/bookingStatusLabel";
import { NOTES_MAX_LENGTH, NOTES_PLACEHOLDER, notesCounter, notesError, notesForCreate } from "@/lib/bookingNotes";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCloseOnBrowserBack } from "@/lib/useCloseOnBrowserBack";
import { adminRequest, adminJsonInit } from "@/lib/adminFetch";
import { getNights } from "@/lib/bookings";
import { BOOKING_CHANNELS, BOOKING_CHANNEL_LABELS } from "@/lib/bookingChannel";
import { parsePartySize } from "@/lib/bookingPurpose";
import {
  NO_MANUAL_PRICE,
  agreedTotalForRequest,
  agreedTotalServerError,
  editManualPrice,
  followCalculatedPrice,
  priceHeadline,
  startManualPrice,
  useCalculatedPrice,
  validateManualPrice,
  type ManualPriceState,
} from "@/lib/manualPrice";
import { formatDateRange } from "@/lib/formatDate";
import {
  prefillFromGuest,
  staffBookingDatesValid,
  validateStaffBookingForm,
  type StaffBookingFormErrors,
} from "@/lib/staffBookingForm";
import { quoteStaffBooking } from "@/lib/staffBookingQuoteClient";
import type { Booking, BookingChannel, BookingPurpose, BookingScheduleQuote, Guest, Room, RoomUnit, StaffBookingCreateInput } from "@/lib/types";
import BookingPurposePartyFields from "@/components/admin/BookingPurposePartyFields";
import GuestSearchPicker from "@/components/admin/GuestSearchPicker";
import { formatBaht } from "@/lib/money";

const QUOTE_DEBOUNCE_MS = 300;

// Without `room` (the New booking button on Today, Bookings and the calendar - NewBookingButton) the form also asks for
// the room type and, optionally, the room; rooms taken on the chosen nights are marked from the server's availability.
//
// From the booking calendar grid it is opened two ways, both landing here with the same props shape:
// dragging out a date range on a free row (wide-enough columns - the range is already precise,
// see DRAG_THRESHOLD_PX in lib/calendarLayout.ts), or a single click on a free cell at a denser
// zoom where a drag can't reliably land on the intended day (checkIn/checkOut default to that one
// clicked day). Either way `checkIn`/`checkOut` below are only a *starting point* - editable
// before saving, so a click that landed a day off is caught here, not after the booking exists.
//
// Creates and assigns the room in one atomic call (POST /bookings/staff) rather than the two-step
// POST /bookings + PUT /bookings/{id}/room-unit the public guest flow uses — see that
// endpoint's description for why: it would otherwise email every manager on every walk-in the
// front desk types in, require a guest email address a walk-in may not have, and leave a
// create-then-assign window where the booking exists with no room if the second call lost a race.
//
// The price shown before saving is the server's (POST /bookings/staff/quote, re-asked whenever the
// dates change) - the same pricing the create call uses, never a client-side sum. It's advisory:
// the create call re-prices, and the "Booking created" screen shows the total actually stored.
//
// An existing guest can be picked from their card (GuestSearchPicker): that fills the booking's
// own name/email/phone snapshot from the card and links the booking to exactly that card
// (guestId), instead of the server's find-or-create by email.
//
// A MANAGER+ can type the price of the whole stay instead of the calculated one ("Set price manually",
// agreedTotal on POST /bookings/staff - the server spreads and freezes it per night; lib/manualPrice.ts
// decides what is sent). The calculated price stays visible beside it. Off, agreedTotal is not sent.
//
// Validation is this form's own (lib/staffBookingForm.ts), in English, next to each field - the
// form is noValidate, because the browser's own "required" bubble speaks the browser's language.
export default function BookingCreateFromGridModal({
  room,
  checkIn: initialCheckIn,
  checkOut: initialCheckOut,
  canSetPrice,
  onClose,
  onCreated,
}: {
  /** The room the calendar was clicked on; omitted = chosen in the form. */
  room?: { roomId: string; roomTypeName: string; roomUnitId: string; roomUnitLabel: string };
  checkIn: string;
  checkOut: string;
  // MANAGER+ - the server refuses agreedTotal from anyone else (403); this only hides the button.
  canSetPrice: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [roomId, setRoomId] = useState(room?.roomId ?? "");
  const [roomUnitId, setRoomUnitId] = useState<string | null>(room?.roomUnitId ?? null);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [units, setUnits] = useState<RoomUnit[] | null>(null);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Map<string, string>>(new Map());
  // Below MANAGER a booking cannot start before today (the server's 403): the same rule as the dates form of a booking.
  const todayKey = hotelDateKey(new Date());
  const earliestCheckIn = earliestArrival(todayKey, todayKey, canSetPrice);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [pickedGuest, setPickedGuest] = useState<Guest | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  // Starts unset on purpose: the backend requires a channel with no default, and a preselected
  // value would get submitted unread just the same as a silent server-side default.
  const [channel, setChannel] = useState<BookingChannel | "">("");
  const [purpose, setPurpose] = useState<BookingPurpose>("STANDARD");
  // Adults starts at 1, the smallest party a booking can be, so a default left unread can never put
  // a booking over the room's capacity (2 would, in a single). The field is empty-able and still
  // validated. Children defaults to 0.
  const [adults, setAdults] = useState("1");
  const [children, setChildren] = useState("0");
  // Tentative (NEW) or Confirmed; Confirmed by default, always sent. Optional staff notes, sent only when not empty.
  const [startStatus, setStartStatus] = useState<"NEW" | "CONFIRMED">("CONFIRMED");
  const [notes, setNotes] = useState("");
  // Validation runs on submit and then follows every edit, so an error goes away the moment its field
  // is fixed - not at the next submit, which used to leave a corrected field red until it was pressed.
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Booking | null>(null);
  const [keptOpen, setKeptOpen] = useState(false);
  // Back closes this form instead of leaving the calendar; off once the booking exists, because the
  // "Open booking" link then navigates and must not be undone by giving the history entry back.
  useCloseOnBrowserBack(!created, onClose, true);

  const [quote, setQuote] = useState<BookingScheduleQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quoteSeq = useRef(0);
  const [price, setPrice] = useState<ManualPriceState>(NO_MANUAL_PRICE);
  const [priceServerError, setPriceServerError] = useState<string | null>(null);

  // A past arrival typed by hand is told at once (not only after a save attempt), and no quote is asked for it:
  // the server would answer about busy dates, not about who may enter a back-dated booking.
  const pastArrival =
    earliestCheckIn !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && checkIn < earliestCheckIn
      ? "Only a manager can create a booking that starts in the past."
      : undefined;
  const fieldErrors: StaffBookingFormErrors = useMemo(
    () =>
      submitAttempted
        ? validateStaffBookingForm({ guestName, guestEmail, guestPhone, checkIn, checkOut, channel, adults, children }, earliestCheckIn)
        : pastArrival
          ? { checkIn: pastArrival }
          : {},
    [submitAttempted, pastArrival, guestName, guestEmail, guestPhone, checkIn, checkOut, channel, adults, children, earliestCheckIn],
  );
  // Shown once the amount has been edited or a save was tried, so the box doesn't open already red.
  const priceError =
    price.manual && (submitAttempted || price.touched) ? (validateManualPrice(price.amount) ?? priceServerError) : null;
  const notesProblem = submitAttempted || notes.length > NOTES_MAX_LENGTH ? notesError(notes) : null;
  const roomProblem = submitAttempted && !roomId ? "Choose a room type." : null;
  const hasFieldErrors = roomProblem !== null || Object.keys(fieldErrors).length > 0 || priceError !== null || notesProblem !== null;

  const datesValid = staffBookingDatesValid(checkIn, checkOut) && !pastArrival;

  // A click beside the form closes it only while nothing has been typed: one stray click used to lose a whole booking.
  const typedIn = Boolean(
    guestName || guestEmail || guestPhone || pickedGuest || channel || notes || price.manual ||
      checkIn !== initialCheckIn || checkOut !== initialCheckOut || adults !== "1" || children !== "0" || purpose !== "STANDARD" ||
      roomId !== (room?.roomId ?? ""),
  );
  const closeFromOutside = saving ? undefined : typedIn && !created ? () => setKeptOpen(true) : created ? onCreated : onClose;

  useEffect(() => {
    if (room) return;
    adminRequest<Room[]>("/rooms", undefined, "Could not load the room types.").then((result) => {
      if (result.ok) setRooms(sortRoomsByName(result.data.filter((r) => r.activeUnitCount > 0)));
      else setRoomsError(result.error);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (room || !roomId) return;
    let cancelled = false;
    setUnits(null);
    adminRequest<RoomUnit[]>(`/room-units?roomId=${roomId}`, undefined, "Could not load the rooms of this type.").then((result) => {
      if (cancelled) return;
      if (result.ok) setUnits(sortUnitsByLabel(result.data.filter((u) => u.isActive)));
      else setRoomsError(result.error);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // Which rooms are taken on these nights. Only a hint: a failed read marks nothing and the server still decides.
  useEffect(() => {
    setBusy(new Map());
    if (room || !roomId || !datesValid) return;
    let cancelled = false;
    Promise.all(monthsOfRange(checkIn, checkOut).map((month) => fetchAvailability(roomId, month))).then((results) => {
      if (cancelled) return;
      const taken = busyUnits(results.flatMap((r) => (r.ok ? r.days : [])), checkIn, checkOut, "");
      setBusy(taken);
      setRoomUnitId((current) => (current && taken.has(current) ? null : current));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, checkIn, checkOut, datesValid]);
  const manualMoneyBlocked = price.manual ? moneyProblem([price.amount]) : null;
  const nights = datesValid ? getNights(checkIn, checkOut).length : 0;
  const headline = priceHeadline(price, quote?.totalPrice ?? null);

  // Re-price whenever the dates change. Only the latest answer is shown - a slow response for
  // dates the user has already changed must not overwrite the current one.
  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    if (!datesValid || !roomId) {
      setQuoting(false);
      return;
    }
    const seq = ++quoteSeq.current;
    setQuoting(true);
    const timer = setTimeout(async () => {
      const result = await quoteStaffBooking({ roomId, checkIn, checkOut, roomUnitId });
      if (seq !== quoteSeq.current) return;
      setQuoting(false);
      if (!result.ok) {
        setQuoteError(result.error);
        return;
      }
      setQuote(result.data);
      // An amount nobody typed in follows the new dates' price; one they typed stays.
      setPrice((p) => followCalculatedPrice(p, result.data.totalPrice));
    }, QUOTE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [roomId, roomUnitId, checkIn, checkOut, datesValid]);

  function handlePickGuest(guest: Guest) {
    setPickedGuest(guest);
    const prefill = prefillFromGuest(guest);
    setGuestName(prefill.guestName);
    setGuestEmail(prefill.guestEmail);
    setGuestPhone(prefill.guestPhone);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitAttempted(true);
    setError(null);
    const errors = validateStaffBookingForm({ guestName, guestEmail, guestPhone, checkIn, checkOut, channel, adults, children }, earliestCheckIn);
    if (Object.keys(errors).length > 0 || !channel || !roomId) return;
    if (manualMoneyBlocked) return;
    if (price.manual && validateManualPrice(price.amount)) return; // shown under the amount
    if (notesError(notes)) return; // shown under the notes
    const party = parsePartySize(adults, children);
    if ("error" in party) return; // already reported by validateStaffBookingForm
    setSaving(true);
    setError(null);
    setPriceServerError(null);

    const agreedTotal = agreedTotalForRequest(price);
    const body: StaffBookingCreateInput = {
      roomId,
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim() || null,
      guestPhone: guestPhone.trim() || null,
      checkIn,
      checkOut,
      roomUnitId,
      channel,
      purpose,
      adults: party.adults,
      children: party.children,
      guestId: pickedGuest?.id ?? null,
      status: startStatus,
      ...(notesForCreate(notes) !== undefined ? { notes: notesForCreate(notes) } : {}),
      // Left out of the body entirely unless the price is set by hand.
      ...(agreedTotal !== undefined ? { agreedTotal } : {}),
    };

    const result = await adminRequest<Booking>("/bookings/staff", adminJsonInit("POST", body), "Could not create this booking.");
    setSaving(false);
    if (!result.ok) {
      const onPrice = agreedTotalServerError(result.status, result.body);
      if (onPrice) setPriceServerError(onPrice);
      else setError(result.error);
      return;
    }
    setCreated(result.data);
  }

  const inputClass = (field: keyof StaffBookingFormErrors) =>
    `w-full bg-ink border rounded-lg px-3 py-2 text-sm ${fieldErrors[field] ? "border-coral" : "border-cream/20"}`;
  const fieldError = (field: keyof StaffBookingFormErrors) =>
    fieldErrors[field] ? <p className="text-xs text-coral mt-1">{fieldErrors[field]}</p> : null;

  return (
    <div className="fixed inset-0 z-50 bg-ink/80 flex items-center justify-center p-4" {...closeOnBackdrop(closeFromOutside)}>
      <div
        role="dialog" aria-busy={saving}
        aria-modal="true"
        aria-label="New booking"
        className="bg-ink2 border border-cream/15 rounded-xl p-6 max-w-md w-full max-h-[calc(100vh-2rem)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {created ? (
          <div className="space-y-4">
            <p className="eyebrow text-sea">Booking created</p>
            <p className="text-cream">
              {created.guestName} — {created.roomUnit?.label ?? "no room assigned yet"} ({created.room.name})
            </p>
            <p className="text-sm text-cream/60">
              {formatDateRange(created.checkIn, created.checkOut)} ({nights} night{nights === 1 ? "" : "s"})
            </p>
            <p className="font-display italic text-3xl text-coral">{formatBaht(created.totalPrice)}</p>
            {created.warning && <p className="text-sm text-amber-400">{created.warning}</p>}
            {created.guest && <p className="text-xs text-cream/50">Linked to guest card {created.guest.name}.</p>}
            <div className="flex gap-3">
              <Link
                href={`/admin/bookings/${created.id}`}
                className="flex-1 text-center rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium"
              >
                Open booking
              </Link>
              <button
                type="button"
                onClick={onCreated}
                className="flex-1 rounded-full border border-cream/25 hover:border-cream/50 transition-colors px-5 py-2.5 text-sm font-medium"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <div>
              <p className="eyebrow text-sea mb-1">New booking</p>
              {room && (
                <p className="text-cream">
                  {room.roomTypeName} — {room.roomUnitLabel}
                </p>
              )}
              <p className="text-xs text-cream/40 mt-1">
                Fields marked <span className="text-coral">*</span> are required.
              </p>
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block"><span className="eyebrow text-cream/60 block mb-1">
                  Check-in <span className="text-coral">*</span>
                </span>
                <input type="date" value={checkIn} min={earliestCheckIn} onChange={(e) => setCheckIn(e.target.value)} className={inputClass("checkIn")} /></label>
                {fieldError("checkIn")}
              </div>
              <div className="flex-1">
                <label className="block"><span className="eyebrow text-cream/60 block mb-1">
                  Check-out <span className="text-coral">*</span>
                </span>
                <input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={inputClass("checkOut")} /></label>
                {fieldError("checkOut")}
              </div>
            </div>

            {!room && (
              <>
                <div>
                  <label htmlFor="new-booking-room-type" className="eyebrow text-cream/60 block mb-1">
                    Room type <span className="text-coral">*</span>
                  </label>
                  <select
                    id="new-booking-room-type"
                    value={roomId}
                    onChange={(e) => {
                      setRoomId(e.target.value);
                      setRoomUnitId(null);
                    }}
                    className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm ${roomProblem ? "border-coral" : "border-cream/20"}`}
                  >
                    <option value="" disabled>
                      {rooms === null && !roomsError ? "Loading…" : "Choose a room type"}
                    </option>
                    {(rooms ?? []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  {roomProblem && <p className="text-xs text-coral mt-1">{roomProblem}</p>}
                </div>
                {roomId && (
                  <div>
                    <label htmlFor="new-booking-room-unit" className="eyebrow text-cream/60 block mb-1">
                      Room
                    </label>
                    <select
                      id="new-booking-room-unit"
                      value={roomUnitId ?? ""}
                      onChange={(e) => setRoomUnitId(e.target.value || null)}
                      className="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">Not assigned yet</option>
                      {(units ?? []).map((u) => {
                        const taken = busy.get(u.id);
                        return (
                          <option key={u.id} value={u.id} disabled={taken !== undefined}>
                            {taken !== undefined ? `${u.label} — ${taken}` : u.label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
                {roomsError && <p className="text-xs text-coral">{roomsError}</p>}
              </>
            )}

            {/* Prefilled from the click/drag on the grid but always editable above - a single
                click at a dense zoom only aims at the day, not the exact range, so this is where
                a wrong guess gets caught before the booking is created, not after. The price is
                the server's quote for these dates. */}
            <div className="bg-ink border border-cream/10 rounded-lg px-3 py-2 text-sm">
              {!datesValid ? (
                pastArrival ? (
                  <span className="text-cream/50">Choose a check-in that is not in the past to see the price.</span>
                ) : (
                  <span className="text-cream/50">Pick a check-out after check-in to see the price.</span>
                )
              ) : !roomId ? (
                <span className="text-cream/50">Choose a room type to see the price.</span>
              ) : quoting ? (
                <span className="text-cream/50">
                  {nights} night{nights === 1 ? "" : "s"} · pricing…
                </span>
              ) : quoteError ? (
                <span className="text-coral">{quoteError}</span>
              ) : quote ? (
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-cream/60">
                      {quote.nights} night{quote.nights === 1 ? "" : "s"}
                    </span>
                    <span className="flex items-baseline gap-3">
                      {headline.ratePlan && <span className="text-xs text-cream/50">{headline.ratePlan}</span>}
                      <span className="font-display italic text-2xl text-coral">{headline.headline}</span>
                    </span>
                  </div>
                  {!quote.available && <p className="text-xs text-coral mt-1">{quote.reason ?? "This room isn't free for these dates."}</p>}
                </div>
              ) : null}

              {canSetPrice && datesValid && roomId && (
                <div className="mt-2 pt-2 border-t border-cream/10">
                  {price.manual ? (
                    <div className="space-y-2">
                      <div className="flex justify-end text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setPrice(useCalculatedPrice());
                            setPriceServerError(null);
                          }}
                          className="text-sea hover:underline"
                        >
                          Use calculated price
                        </button>
                      </div>
                      <label htmlFor="new-booking-price" className="eyebrow text-cream/60 block">Price for the whole stay (฿)</label>
                      <MoneyField id="new-booking-price"
                        value={price.amount}
                        onValueChange={(v) => {
                          setPrice(editManualPrice(price, v));
                          setPriceServerError(null);
                        }}
                        className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm ${priceError ? "border-coral" : "border-cream/20"}`}
                      />
                      {priceError && <p className="text-xs text-coral">{priceError}</p>}
                    </div>
                  ) : (
                    <button type="button" onClick={() => setPrice(startManualPrice(quote?.totalPrice ?? null))} className="text-xs text-sea hover:underline">
                      Set price manually
                    </button>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="eyebrow text-cream/60 block mb-1">Existing guest</label>
              <GuestSearchPicker picked={pickedGuest} onPick={handlePickGuest} onClear={() => setPickedGuest(null)} />
            </div>

            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">
                Guest name <span className="text-coral">*</span>
              </span>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                autoFocus
                className={inputClass("guestName")}
              /></label>
              {fieldError("guestName")}
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Email</span>
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="Walk-in — leave blank if none"
                className={inputClass("guestEmail")}
              /></label>
              {fieldError("guestEmail")}
            </div>
            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Phone</span>
              <input type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className={inputClass("guestPhone")} /></label>
              {fieldError("guestPhone")}
            </div>

            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">
                Channel <span className="text-coral">*</span>
              </span>
              <select value={channel} onChange={(e) => setChannel(e.target.value as BookingChannel)} className={inputClass("channel")}>
                <option value="" disabled>
                  How did this booking come in?
                </option>
                {BOOKING_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {BOOKING_CHANNEL_LABELS[c]}
                  </option>
                ))}
              </select></label>
              {fieldError("channel")}
            </div>

            <BookingPurposePartyFields
              purpose={purpose}
              onPurposeChange={setPurpose}
              adults={adults}
              onAdultsChange={setAdults}
              childCount={children}
              onChildCountChange={setChildren}
              inputClassName="w-full bg-ink border border-cream/20 rounded-lg px-3 py-2 text-sm"
              adultsError={fieldErrors.adults}
              childrenError={fieldErrors.children}
            />

            <fieldset>
              <legend className="eyebrow text-cream/60 mb-1">Booking status</legend>
              <div className="flex gap-2">
                {(["NEW", "CONFIRMED"] as const).map((s) => (
                  <label
                    key={s}
                    className={`flex-1 text-center cursor-pointer rounded-lg border px-3 py-2 text-sm ${
                      startStatus === s ? "border-sea bg-sea/15 text-cream" : "border-cream/20 text-cream/60"
                    }`}
                  >
                    <input type="radio" name="startStatus" value={s} checked={startStatus === s} onChange={() => setStartStatus(s)} className="sr-only" />
                    {bookingStatusLabel(s)}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="block"><span className="eyebrow text-cream/60 block mb-1">Notes</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder={NOTES_PLACEHOLDER}
                className={`w-full bg-ink border rounded-lg px-3 py-2 text-sm ${notesProblem ? "border-coral" : "border-cream/20"}`}
              /></label>
              <p className={`text-xs mt-1 ${notesProblem ? "text-coral" : "text-cream/40"}`}>{notesProblem ?? notesCounter(notes)}</p>
            </div>

            {hasFieldErrors && <p className="text-sm text-coral">Fix the highlighted fields.</p>}
            {error && <p className="text-sm text-coral">{error}</p>}
            {keptOpen && <p className="text-sm text-amber-400">Still open: nothing is saved yet. Press Cancel to close it without saving.</p>}
            {manualMoneyBlocked && <p className="text-sm text-coral" role="alert">{manualMoneyBlocked}</p>}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving || manualMoneyBlocked !== null}
                className="rounded-full bg-coral hover:bg-coraldeep transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-60"
              >
                {saving ? "Creating…" : "Create booking"}
              </button>
              <button type="button" onClick={onClose} className="text-sm text-cream/60 hover:text-cream transition-colors">
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
