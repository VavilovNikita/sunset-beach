import { describe, expect, it } from "vitest";
import { isForeignWrite } from "@/lib/sameOrigin";

describe("isForeignWrite", () => {
  it("lets our own pages write, and anybody read", () => {
    expect(isForeignWrite("POST", "same-origin")).toBe(false);
    expect(isForeignWrite("GET", "cross-site")).toBe(false);
  });
  it("refuses a write sent by another site, a sibling subdomain included", () => {
    expect(isForeignWrite("POST", "cross-site")).toBe(true);
    expect(isForeignWrite("DELETE", "same-site")).toBe(true);
    expect(isForeignWrite("POST", "none")).toBe(true);
  });
  it("lets a caller without the header through", () => {
    expect(isForeignWrite("POST", null)).toBe(false);
  });
});
