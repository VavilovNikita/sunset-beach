"use client";

import { useEffect, useRef, useState } from "react";
import { usePolling } from "@/lib/usePolling";
import { fetchGuestMenu } from "@/lib/guestOrderClient";
import { addRoomServiceOrderItems, fetchRoomServiceOrders, submitRoomServiceOrder } from "@/lib/roomServiceOrderClient";
import { cartToItems, type CartLine } from "@/lib/guestCart";
import { orderToAddTo, sentNotice, type SentNotice } from "@/lib/guestOrderNotice";
import type { MenuItem } from "@/lib/posTypes";
import type { GuestOrderView } from "@/lib/guestOrderTypes";
import type { GuestBooking } from "@/lib/guestSession";
import { formatBaht } from "@/lib/money";
import { formatTimestamp } from "@/lib/formatDate";
import GuestBasket from "@/components/GuestBasket";

const POLL_INTERVAL_MS = 15000;

const STATUS_LABELS: Record<GuestOrderView["status"], string> = {
  OPEN: "Open",
  SENT: "Sent to the kitchen",
  PAID: "Closed",
  CANCELLED: "Cancelled",
};

// Room-service ordering for a signed-in, CHECKED_IN guest (app/guest/room-service/page.tsx) - the authenticated
// counterpart of GuestOrderClient's dine-in door, with the same basket (GuestBasket): nothing is ordered until Send.
// The guest's orders of this stay are read from the server (GET /guest/orders), so a reload no longer loses them - a
// guest who saw an empty page used to order dinner twice. Another round goes onto the newest order still open.
//
// The server re-checks ownership and CHECKED_IN on every write (RoomServiceOrderingService); `bookings` here is only
// which room to offer. A 404 from a write is that gate (not this guest's, no longer checked in) and gets one message.
export default function GuestRoomServiceClient({ bookings }: { bookings: GuestBooking[] }) {
  const [bookingId, setBookingId] = useState<string | null>(bookings.length === 1 ? bookings[0].id : null);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  // null until they have been read: not the same as "nothing ordered yet".
  const [orders, setOrders] = useState<GuestOrderView[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<SentNotice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  // Where a Send whose answer was lost went (an order, or `null` for a new one). Pressing Send again must be the same
  // request, or its key no longer matches: the order it did create would be found open and given everything twice.
  const unanswered = useRef<{ orderId: string | null } | null>(null);

  async function refetchOrders(): Promise<GuestOrderView[] | null> {
    const result = await fetchRoomServiceOrders();
    if (!result.ok) {
      setOrdersError(result.error);
      return null;
    }
    setOrdersError(null);
    setOrders(result.data);
    return result.data;
  }

  useEffect(() => {
    if (bookings.length === 0) return;
    fetchGuestMenu().then((result) => {
      if (result.ok) setMenu(result.data);
      else setMenuError("The menu could not be loaded. Reload the page, or call the front desk to order.");
    });
    refetchOrders();
    // Once per page: nothing reactive is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Not while an order is being sent: an answer read before it would take it off the screen again.
  usePolling(() => refetchOrders(), POLL_INTERVAL_MS, bookings.length > 0 && gateError === null && !sending);

  async function handleSend() {
    if (!bookingId || cart.length === 0 || sending) return;
    setActionError(null);
    setNotice(null);
    setSending(true);
    let target = unanswered.current;
    if (target === null) {
      // Read afresh: the order on screen may have been closed by the staff since, and a list that never loaded must
      // not turn into a second order beside the first.
      const current = await refetchOrders();
      if (current === null) {
        setSending(false);
        setActionError("Your order was not sent — check your connection and press Send again.");
        return;
      }
      const booking = bookings.find((b) => b.id === bookingId);
      const open = orderToAddTo(current, { label: booking?.roomLabel ?? null, only: bookings.length === 1 });
      target = { orderId: open?.id ?? null };
    }
    const items = cartToItems(cart);
    const result = target.orderId ? await addRoomServiceOrderItems(target.orderId, items) : await submitRoomServiceOrder(bookingId, items);
    unanswered.current = !result.ok && (result.status === 0 || result.status >= 500) ? target : null;
    setSending(false);

    if (result.ok) {
      const written = result.data;
      setOrders((prev) => [written, ...(prev ?? []).filter((o) => o.id !== written.id)]);
      setCart([]);
      setNotice(sentNotice(written));
      return;
    }
    if (result.status === 404) {
      setGateError("This room is no longer available for room service — you may have been checked out. Please contact the front desk.");
      return;
    }
    setActionError(result.error);
  }

  if (bookings.length === 0) {
    return (
      <div className="bg-ink2/40 border border-cream/10 rounded-xl p-6">
        <p className="text-cream/60 text-sm">Room service is available once you're checked in — ask the front desk if you've just arrived.</p>
      </div>
    );
  }

  if (!bookingId) {
    return (
      <div>
        <p className="eyebrow text-cream/50 mb-3">Which room?</p>
        <ul className="space-y-2">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <button
                type="button"
                onClick={() => setBookingId(booking.id)}
                className="w-full text-left bg-ink2 border border-cream/10 rounded-xl px-4 py-3 hover:border-sea/40 transition-colors"
              >
                <p className="text-cream text-sm">{booking.roomLabel ? `Room ${booking.roomLabel}` : booking.roomName}</p>
                <p className="text-xs text-cream/50 mt-0.5">{booking.roomName}</p>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (gateError) {
    return <p className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3">{gateError}</p>;
  }

  return (
    <div>
      {notice && (
        <p role="status" className={`text-sm rounded-xl px-4 py-3 mb-6 border ${notice.problem ? "text-coral bg-coral/10 border-coral/30" : "text-cream/70 bg-ink2 border-cream/10"}`}>
          {notice.text}
        </p>
      )}

      {ordersError && (
        <p role="alert" className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3 mb-6">
          {ordersError} {orders === null ? "What you have already ordered is not shown." : "What you see below may be out of date."}
        </p>
      )}

      {orders && orders.length > 0 && (
        <div className="mb-8 space-y-5">
          <p className="eyebrow text-cream/50">Your orders this stay</p>
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} showRoom={bookings.length > 1} />
          ))}
        </div>
      )}

      <GuestBasket
        menu={menu}
        menuError={menuError}
        cart={cart}
        onCartChange={(change) => {
          setNotice(null);
          unanswered.current = null;
          setCart(change);
        }}
        sending={sending}
        error={actionError}
        onSend={handleSend}
      />
    </div>
  );
}

function OrderCard({ order, showRoom }: { order: GuestOrderView; showRoom: boolean }) {
  return (
    <div className="bg-ink2 border border-cream/10 rounded-xl p-4">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <p className="text-cream text-sm">
          Order{order.number ? ` #${order.number}` : ""}
          {showRoom && <span className="text-cream/50"> · {order.locationLabel}</span>}
          {order.createdAt && <span className="text-cream/50 text-xs"> · {formatTimestamp(order.createdAt)}</span>}
        </p>
        <p className="text-xs text-cream/60 shrink-0">{STATUS_LABELS[order.status]}</p>
      </div>
      <ul className="space-y-1.5">
        {order.items.map((item, index) => (
          <li key={index} className="flex items-start justify-between gap-3 text-sm">
            <div className="min-w-0">
              <p className="text-cream/80">
                {item.quantity}× {item.name}
              </p>
              {item.note && <p className="text-xs text-cream/50">{item.note}</p>}
            </div>
            <p className="text-cream/60 shrink-0">{formatBaht(Number(item.unitPrice) * item.quantity)}</p>
          </li>
        ))}
      </ul>
      {order.status !== "CANCELLED" && (
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-cream/10">
          <p className="text-cream/70 text-sm">Total (added to your room folio)</p>
          <p className="font-display italic text-xl text-coral">{formatBaht(order.total)}</p>
        </div>
      )}
    </div>
  );
}
