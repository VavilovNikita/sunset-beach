"use client";

import { categoriesInOrder } from "@/lib/menuCategories";
import { useState } from "react";
import { addToCart, cartItemCount, CART_NOTE_MAX, removeFromCart, removeOneFromCart, setCartNote, type CartLine } from "@/lib/guestCart";
import { canAddOne } from "@/lib/orderQuantity";
import type { MenuItem } from "@/lib/posTypes";
import { formatBaht } from "@/lib/money";
import MenuThumb from "@/components/MenuThumb";

// What a guest picks from and what they have picked - the same on the table's QR page (GuestOrderClient) and in room
// service (GuestRoomServiceClient), so a tap means the same thing in both: it goes to the basket, and nothing is
// ordered until Send. Room service used to order on every tap, a mistaken one included.
export default function GuestBasket({
  menu,
  menuError,
  cart,
  onCartChange,
  sending,
  error,
  onSend,
  menuTitle = "Menu",
}: {
  menu: MenuItem[] | null;
  // The menu could not be loaded: said so, never "Loading" for ever.
  menuError: string | null;
  cart: CartLine[];
  onCartChange: (change: (cart: CartLine[]) => CartLine[]) => void;
  sending: boolean;
  error: string | null;
  onSend: () => void;
  menuTitle?: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const categories = categoriesInOrder(menu ?? []);
  const category = picked !== null && categories.includes(picked) ? picked : (categories[0] ?? null);
  const visible = (menu ?? []).filter((m) => m.category === category);

  return (
    <>
      {cart.length > 0 && (
        <div className="mb-8 bg-ink2 border border-sea/40 rounded-xl p-4">
          <p className="eyebrow text-sea mb-3">To send ({cartItemCount(cart)})</p>
          <div className="space-y-4">
            {cart.map((line) => {
              const name = menu?.find((m) => m.id === line.menuItemId)?.name ?? "Item";
              return (
                <div key={line.menuItemId}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-cream text-sm min-w-0 break-words">{name}</p>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`One fewer ${name}`}
                        disabled={sending}
                        onClick={() => onCartChange((c) => removeOneFromCart(c, line.menuItemId))}
                        className="w-11 h-11 rounded-full bg-ink text-cream active:bg-cream/10 disabled:opacity-50"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-cream text-sm">{line.quantity}</span>
                      <button
                        type="button"
                        aria-label={`One more ${name}`}
                        disabled={sending || !canAddOne(line.quantity)}
                        onClick={() => onCartChange((c) => addToCart(c, line.menuItemId))}
                        className="w-11 h-11 rounded-full bg-ink text-cream active:bg-cream/10 disabled:opacity-50"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => onCartChange((c) => removeFromCart(c, line.menuItemId))}
                        className="ml-1 min-h-[44px] min-w-[44px] text-xs text-cream/50 active:text-coral px-2 py-2 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    aria-label={`Note for ${name}`}
                    placeholder="Note (optional), e.g. no onions"
                    maxLength={CART_NOTE_MAX}
                    value={line.note ?? ""}
                    disabled={sending}
                    onChange={(e) => onCartChange((c) => setCartNote(c, line.menuItemId, e.target.value))}
                    className="mt-1 w-full min-h-[44px] bg-ink border border-cream/15 rounded-lg px-3 py-2 text-base text-cream placeholder:text-cream/30 focus:outline-none focus:border-sea disabled:opacity-50"
                  />
                </div>
              );
            })}
          </div>
          {error && (
            <p role="alert" className="text-sm text-coral mt-3">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={onSend}
            disabled={sending}
            className="mt-4 w-full rounded-xl bg-coral active:bg-coraldeep transition-colors py-3 text-sm font-medium disabled:opacity-60"
          >
            {sending ? "Sending…" : "Send order"}
          </button>
          <p className="text-xs text-cream/40 mt-2">Nothing is ordered until you press Send. The total is confirmed once it is sent.</p>
        </div>
      )}

      <p className="eyebrow text-cream/50 mb-3">{menuTitle}</p>
      {menuError && <p className="text-sm text-coral py-2">{menuError}</p>}
      {!menu && !menuError && <p className="text-cream/50 text-sm py-2">Loading menu…</p>}
      {categories.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-1 px-1">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setPicked(c)}
              className={`shrink-0 min-h-[44px] text-sm rounded-full px-4 py-2.5 font-medium transition-colors ${
                category === c ? "bg-coral text-cream" : "bg-ink2 text-cream/60"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={sending}
            onClick={() => onCartChange((c) => addToCart(c, item.id))}
            className="rounded-xl bg-ink2 border border-cream/10 active:bg-sea/15 active:border-sea/40 transition-colors min-h-[44px] px-3 py-2.5 text-left disabled:opacity-50 flex items-center gap-2.5"
          >
            <MenuThumb imagePath={item.imagePath} alt="" className="w-10 h-10" sizes="40px" />
            <div className="min-w-0">
              <p className="text-cream text-sm leading-snug">{item.name}</p>
              <p className="text-cream/50 text-xs mt-0.5">{formatBaht(item.price)}</p>
            </div>
          </button>
        ))}
        {menu && visible.length === 0 && <p className="col-span-2 text-cream/50 text-sm py-2">No items on the menu right now.</p>}
      </div>
    </>
  );
}
