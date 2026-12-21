import { describe, expect, it } from "vitest";
import {
  ROSTER_TABS,
  canChangeCertificateFlag,
  canChangeStaffSetup,
  canDeleteCertificates,
  canEditRoster,
  canHandleCertificates,
  canOpenRoster,
  canRecordSickLeave,
  parseRosterTab,
  seesStaffData,
  visibleRosterTabs,
} from "./rosterAccess";
import type { JobFunction, Role } from "@/lib/session";

const tabs = (role: Role, functions: JobFunction[] = []) => visibleRosterTabs(role, functions).map((t) => t.key);
const ALL = ROSTER_TABS.map((t) => t.key);

describe("who may open and edit the roster", () => {
  it("lets MANAGER+ edit and everyone else only read", () => {
    expect(canEditRoster("ADMIN")).toBe(true);
    expect(canEditRoster("MANAGER")).toBe(true);
    // The HR function never makes anyone an editor.
    expect(canEditRoster("CASHIER")).toBe(false);
    expect(canEditRoster("WAITER")).toBe(false);
  });

  it("opens the page to MANAGER+ or the HR function only", () => {
    expect(canOpenRoster("WAITER", [])).toBe(false);
    expect(canOpenRoster("CASHIER", ["THERAPIST", "ENGINEER"])).toBe(false);
    expect(canOpenRoster("WAITER", ["HR"])).toBe(true);
    expect(canOpenRoster("MANAGER", [])).toBe(true);
  });

  it("gives a manager without HR the grid and the shift codes only", () => {
    expect(tabs("MANAGER")).toEqual(["grid", "codes"]);
    expect(parseRosterTab("attendance", "MANAGER", [])).toBe("grid");
    expect(parseRosterTab("today", "MANAGER", [])).toBe("grid");
    expect(parseRosterTab("payrates", "MANAGER", [])).toBe("grid");
  });

  it("gives ADMIN and a manager with HR every tab", () => {
    expect(tabs("ADMIN")).toEqual(ALL);
    expect(tabs("MANAGER", ["HR"])).toEqual(ALL);
  });

  it("gives the HR director below MANAGER everything but the shift codes", () => {
    const expected = ALL.filter((k) => k !== "codes");
    expect(tabs("WAITER", ["HR"])).toEqual(expected);
    expect(tabs("CASHIER", ["HR"])).toEqual(expected);
  });

  it("keeps staff data, sick leave and certificates to ADMIN and HR", () => {
    for (const check of [seesStaffData, canRecordSickLeave, canHandleCertificates]) {
      expect(check("ADMIN", [])).toBe(true);
      expect(check("WAITER", ["HR"])).toBe(true);
      expect(check("MANAGER", ["HR"])).toBe(true);
      expect(check("MANAGER", [])).toBe(false);
      expect(check("CASHIER", ["THERAPIST"])).toBe(false);
    }
  });

  it("lets only an administrator change the setup and delete a certificate", () => {
    expect(canChangeStaffSetup("ADMIN")).toBe(true);
    expect(canChangeStaffSetup("MANAGER")).toBe(false);
    expect(canChangeCertificateFlag("ADMIN")).toBe(true);
    expect(canChangeCertificateFlag("MANAGER")).toBe(false);
    expect(canDeleteCertificates("ADMIN")).toBe(true);
    expect(canDeleteCertificates("MANAGER")).toBe(false);
  });

  it("sends an unknown tab to the grid", () => {
    expect(parseRosterTab("nonsense", "ADMIN", [])).toBe("grid");
    expect(parseRosterTab(undefined, "ADMIN", [])).toBe("grid");
    expect(parseRosterTab("attendance", "WAITER", ["HR"])).toBe("attendance");
  });
});
