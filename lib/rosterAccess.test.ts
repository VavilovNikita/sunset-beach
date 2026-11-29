import { describe, expect, it } from "vitest";
import {
  ROSTER_TABS,
  canDeleteCertificates,
  canEditRoster,
  canHandleCertificates,
  canOpenRoster,
  canRecordSickLeave,
  parseRosterTab,
  visibleRosterTabs,
} from "./rosterAccess";

describe("who may open and edit the roster", () => {
  it("lets MANAGER+ edit and everyone else only read", () => {
    expect(canEditRoster("ADMIN")).toBe(true);
    expect(canEditRoster("MANAGER")).toBe(true);
    // The HR function never makes anyone an editor - it is a read gate on the backend.
    expect(canEditRoster("CASHIER")).toBe(false);
    expect(canEditRoster("WAITER")).toBe(false);
  });

  it("opens the page to MANAGER+ or the HR function only", () => {
    expect(canOpenRoster("WAITER", [])).toBe(false);
    expect(canOpenRoster("CASHIER", ["THERAPIST", "ENGINEER"])).toBe(false);
    expect(canOpenRoster("WAITER", ["HR"])).toBe(true);
    expect(canOpenRoster("MANAGER", [])).toBe(true);
  });

  it("gives the HR director only the tabs the backend lets them read", () => {
    expect(visibleRosterTabs("MANAGER")).toBe(ROSTER_TABS);
    expect(visibleRosterTabs("WAITER").map((t) => t.key)).toEqual(["grid", "attendance", "certificates"]);
    expect(visibleRosterTabs("CASHIER").map((t) => t.key)).toEqual(["grid", "attendance", "certificates"]);
  });

  it("gives the HR director sick leave and certificates, and no other edit", () => {
    expect(canRecordSickLeave("WAITER", ["HR"])).toBe(true);
    expect(canEditRoster("WAITER")).toBe(false);
    expect(canHandleCertificates("WAITER", ["HR"])).toBe(true);
    expect(canDeleteCertificates("CASHIER")).toBe(false);
  });

  it("lets a manager record sick leave but not open certificates, and only an admin delete them", () => {
    expect(canRecordSickLeave("MANAGER", [])).toBe(true);
    expect(canHandleCertificates("MANAGER", [])).toBe(false);
    expect(canHandleCertificates("MANAGER", ["HR"])).toBe(true);
    expect(canHandleCertificates("ADMIN", [])).toBe(true);
    expect(canDeleteCertificates("ADMIN")).toBe(true);
    expect(canDeleteCertificates("MANAGER")).toBe(false);
    expect(canRecordSickLeave("CASHIER", ["THERAPIST"])).toBe(false);
  });

  it("sends a tab that is not offered to the grid, for that reader only", () => {
    expect(parseRosterTab("payrates", "MANAGER")).toBe("payrates");
    expect(parseRosterTab("payrates", "WAITER")).toBe("grid");
    expect(parseRosterTab("today", "WAITER")).toBe("grid");
    expect(parseRosterTab("attendance", "WAITER")).toBe("attendance");
    expect(parseRosterTab("nonsense", "ADMIN")).toBe("grid");
    expect(parseRosterTab(undefined, "ADMIN")).toBe("grid");
  });
});
