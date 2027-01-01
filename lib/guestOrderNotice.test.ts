import { describe, expect, it } from "vitest";
import { orderToAddTo, sentNotice } from "@/lib/guestOrderNotice";
import type { GuestOrderView } from "@/lib/guestOrderTypes";

function order(id: string, status: GuestOrderView["status"], locationLabel = "Room 101"): GuestOrderView {
  return { id, status, locationLabel, items: [], total: "0.00" };
}

describe("sentNotice", () => {
  it("is the server's warning when nobody was told by a printer", () => {
    expect(sentNotice({ ...order("a", "SENT"), staffNotice: "Please tell a member of staff." })).toEqual({
      text: "Please tell a member of staff.",
      problem: true,
    });
    expect(sentNotice(order("a", "SENT")).problem).toBe(false);
  });
});

describe("orderToAddTo", () => {
  it("takes the newest order that still takes lines", () => {
    const orders = [order("paid", "PAID"), order("new", "SENT"), order("old", "OPEN")];
    expect(orderToAddTo(orders, { label: "101", only: true })?.id).toBe("new");
    expect(orderToAddTo([order("paid", "PAID"), order("gone", "CANCELLED")], { label: "101", only: true })).toBeNull();
  });

  it("with two rooms never adds to the other room's order", () => {
    const orders = [order("other", "SENT", "Room 102"), order("own", "SENT", "Room 101")];
    expect(orderToAddTo(orders, { label: "101", only: false })?.id).toBe("own");
    expect(orderToAddTo(orders, { label: null, only: false })).toBeNull();
  });
});
