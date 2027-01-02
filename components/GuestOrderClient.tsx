"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePolling } from "@/lib/usePolling";
import { fetchGuestMenu, fetchGuestOrder, addGuestOrderItems } from "@/lib/guestOrderClient";
import { cartToItems, type CartLine } from "@/lib/guestCart";
import type { MenuItem } from "@/lib/posTypes";
import type { GuestOrderView } from "@/lib/guestOrderTypes";
import { formatBaht } from "@/lib/money";
import GuestBasket from "@/components/GuestBasket";
import { sentNotice, type SentNotice } from "@/lib/guestOrderNotice";

const STATUS_LABELS: Record<GuestOrderView["status"], string> = {
  OPEN: "Open",
  SENT: "Sent to the kitchen",
  PAID: "Closed",
  CANCELLED: "Cancelled",
};

// The guest-facing dine-in QR ordering screen (app/order/[orderId]/page.tsx) — no login, gated
// entirely by `token`. Polls GET /public/orders/{id} every 5s (same convention as other live
// boards, see lib/usePolling.ts) since several phones may share one table's order and staff may
// ring items in directly.
//
// The backend gives the exact same 404 for a wrong token, an unknown order, and an order that's
// left OPEN/SENT (paid or cancelled) — see OrderService#requireGuestAccess's own javadoc for why
// (a guessing attempt must learn nothing). This component still tells the two situations apart
// for the guest, but only from what it itself has observed, never from anything the server says:
// a 404 on the very first load reads as "this code isn't valid", while a 404 on a later poll
// (after this screen already showed a real order) reads as "this order was just closed" — the
// far more likely explanation once we know the token and id were good a moment ago.
export default function GuestOrderClient({ orderId, token }: { orderId: string; token: string }) {
  const [order, setOrder] = useState<GuestOrderView | null>(null);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  // Picked but not sent: nothing reaches the kitchen until the guest confirms (see lib/guestCart.ts).
  const [cart, setCart] = useState<CartLine[]>([]);
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [transientError, setTransientError] = useState<string | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<SentNotice | null>(null);

  async function refetchOrder(currentOrder: GuestOrderView | null) {
    const result = await fetchGuestOrder(orderId, token);
    if (result.ok) {
      setOrder(result.data);
      setTransientError(null);
      setGateError(null);
      return;
    }
    if (result.status === 404) {
      setGateError(
        currentOrder
          ? "This order has been closed. Thanks for visiting — ask a member of staff if you'd like to order more."
          : "This QR code isn't valid, or the order it points to is no longer open. Ask a member of staff for a fresh code."
      );
      return;
    }
    // A transient failure (network/server error, not the access gate) - keep showing whatever
    // was already on screen and surface it as a banner, never as a full-screen replacement. See
    // this app's own "never swallow a failure into a plausible-looking empty state" rule.
    setTransientError(result.error);
  }

  useEffect(() => {
    if (!token) {
      setGateError("This link is missing its access code. Ask a member of staff for a fresh QR code.");
      return;
    }
    refetchOrder(null);
    fetchGuestMenu().then((result) => {
      if (result.ok) setMenu(result.data);
      else setMenuError("The menu could not be loaded. Reload the page, or order with a member of staff.");
    });
    // Only ever needs to run once per (orderId, token) pair - refetchOrder/fetchGuestMenu read
    // no other reactive state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, token]);

  usePolling(() => refetchOrder(order), 5000, Boolean(token) && gateError === null);

  function changeCart(change: (cart: CartLine[]) => CartLine[]) {
    setNotice(null);
    setCart(change);
  }

  async function handleSend() {
    if (cart.length === 0 || sending) return;
    setActionError(null);
    setSending(true);
    const result = await addGuestOrderItems(orderId, token, cartToItems(cart));
    setSending(false);
    if (result.ok) {
      setOrder(result.data);
      setTransientError(null);
      setCart([]);
      setNotice(sentNotice(result.data));
      return;
    }
    if (result.status === 404) {
      setGateError("This order has been closed. Thanks for visiting — ask a member of staff if you'd like to order more.");
      return;
    }
    setActionError(result.error);
  }

  if (gateError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="max-w-xs">
          <p className="eyebrow text-sea mb-3">Sunset Beach</p>
          <p className="text-cream/70 text-sm">{gateError}</p>
          <Link href="/" className="inline-block mt-6 text-sm text-coral hover:underline">
            Visit our website
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <p className="text-cream/50 text-sm">Loading your order…</p>
      </div>
    );
  }

  const canOrder = order.status === "OPEN" || order.status === "SENT";

  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-16">
      <p className="eyebrow text-sea mb-1">Sunset Beach</p>
      <h1 className="font-display italic text-2xl mb-1">{order.locationLabel}</h1>
      <p className="text-xs text-cream/50 mb-6">{STATUS_LABELS[order.status]}</p>

      {transientError && <p className="text-sm text-coral bg-coral/10 border border-coral/30 rounded-xl px-4 py-3 mb-6">{transientError}</p>}

      {!canOrder && (
        <p className="text-sm text-cream/60 bg-ink2 border border-cream/10 rounded-xl px-4 py-3 mb-6">
          This order is closed and can no longer be added to.
        </p>
      )}

      {order.items.length > 0 && (
        <div className="mb-8">
          <p className="eyebrow text-cream/50 mb-3">Your order</p>
          <div className="space-y-2">
            {order.items.map((item, index) => (
              <div key={index} className="flex items-center justify-between bg-ink2 border border-cream/10 rounded-xl px-4 py-3">
                <div className="min-w-0">
                  <p className="text-cream text-sm">
                    {item.quantity}× {item.name}
                  </p>
                  {item.note && <p className="text-xs text-cream/50 mt-0.5">{item.note}</p>}
                </div>
                <p className="text-cream/70 text-sm shrink-0">
                  {formatBaht(Number(item.unitPrice) * item.quantity)}
                </p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-cream/10">
            <p className="text-cream/70 text-sm">Total</p>
            <p className="font-display italic text-xl text-coral">{formatBaht(order.total)}</p>
          </div>
        </div>
      )}
      {order.items.length === 0 && canOrder && <p className="text-cream/50 text-sm mb-8">No items yet — add something below.</p>}

      {notice && (
        <p role="status" className={`text-sm rounded-xl px-4 py-3 mb-6 border ${notice.problem ? "text-coral bg-coral/10 border-coral/30" : "text-cream/70 bg-ink2 border-cream/10"}`}>
          {notice.text}
        </p>
      )}

      {canOrder && (
        <GuestBasket menu={menu} menuError={menuError} cart={cart} onCartChange={changeCart} sending={sending} error={actionError} onSend={handleSend} />
      )}
    </div>
  );
}
