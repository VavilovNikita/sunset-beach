import { describe, expect, it } from "vitest";
import { nothingToCopy } from "@/lib/rosterClient";
import type { RosterCopyResult } from "@/lib/types";

const base = { created: 0, skippedExisting: 0, skippedNoCurrentCode: 0, sourceFrom: "2026-11-01", sourceTo: "2026-11-30" } as RosterCopyResult;

describe("nothingToCopy", () => {
  it("says why nothing was copied", () => {
    expect(nothingToCopy(base)).toMatch(/^Nothing to copy: .*no shifts/);
    expect(nothingToCopy({ ...base, skippedExisting: 4 })).toMatch(/^Nothing to copy: .*already filled/);
    expect(nothingToCopy({ ...base, skippedNoCurrentCode: 2 })).toMatch(/^Nothing to copy: .*not in force/);
  });
});
