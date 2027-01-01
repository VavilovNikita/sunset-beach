import { describe, expect, it } from "vitest";
import { punchNotSeen, terminalProblem } from "./terminalHealth";

const working = { healthy: true, noActiveTerminal: false, silentTerminals: [] };
const none = { healthy: false, noActiveTerminal: true, silentTerminals: [] };
const silent = { healthy: false, noActiveTerminal: false, silentTerminals: ["Kitchen"] };

describe("the Today board without a working terminal", () => {
  it("calls nobody late while arrivals can't be seen", () => {
    expect(punchNotSeen("LATE", none)).toBe(true);
    expect(punchNotSeen("MISSED", silent)).toBe(true);
    expect(punchNotSeen("LATE", working)).toBe(false);
    expect(punchNotSeen("ON_SHIFT", silent)).toBe(false);
  });

  it("says which terminal is silent, and nothing when the check itself failed", () => {
    expect(terminalProblem(silent)).toContain("Kitchen");
    expect(terminalProblem(working)).toBeNull();
    expect(terminalProblem(null)).toBeNull();
    expect(punchNotSeen("LATE", null)).toBe(false);
  });
});
