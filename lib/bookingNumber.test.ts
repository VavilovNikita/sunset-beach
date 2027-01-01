import { expect, it } from "vitest";
import { bookingNumber } from "./bookingNumber";

it("is the end of the id, as the guest was told it", () => {
  expect(bookingNumber("6d5bdb86-1111-4222-8333-44449096cf9e")).toBe("#9096cf9e");
});
