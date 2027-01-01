import { describe, expect, it } from "vitest";
import { staffName } from "@/lib/staffName";

describe("staffName", () => {
  it("is the name, and the email only without one", () => {
    expect(staffName("Anna", "anna@example.com")).toBe("Anna");
    expect(staffName("  ", "anna@example.com")).toBe("anna@example.com");
    expect(staffName(undefined, null)).toBe("Unknown staff member");
  });
});
