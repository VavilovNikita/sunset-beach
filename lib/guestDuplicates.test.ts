import { describe, expect, it } from "vitest";
import { findDuplicates, phoneKey } from "@/lib/guestDuplicates";
import type { Guest } from "@/lib/types";

const card = (over: Partial<Guest>): Guest => ({ id: "g1", name: "Ann Lee", email: null, phone: null, ...over }) as Guest;

describe("phoneKey", () => {
  it("is the same for every way of writing one Thai number", () => {
    const ways = ["0811112222", "+66811112222", "+66 81-111 2222", "66 81 111 2222", "0066811112222"];
    expect(new Set(ways.map(phoneKey))).toEqual(new Set(["811112222"]));
  });
  it("is empty without digits and keeps a short number", () => {
    expect([phoneKey(null), phoneKey("n/a"), phoneKey("104")]).toEqual(["", "", "104"]);
  });
});

describe("findDuplicates", () => {
  it("names what is the same, each card once", () => {
    const g = card({ email: "Ann@Example.com", phone: "+66811112222" });
    expect(findDuplicates({ name: "Somebody", email: "ann@example.com", phone: "081 111 2222" }, [g, g])).toEqual([
      { guest: g, same: "email and phone" },
    ]);
  });
  it("finds an identical name, and nothing for a card that only contains it", () => {
    expect(findDuplicates({ name: " ann  lee", email: "", phone: "" }, [card({}), card({ id: "g2", name: "Ann Leeds" })])).toHaveLength(1);
  });
  it("does not match two empty fields", () => {
    expect(findDuplicates({ name: "Bob", email: "", phone: "" }, [card({})])).toEqual([]);
  });
});
