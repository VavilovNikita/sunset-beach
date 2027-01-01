import { describe, expect, it } from "vitest";
import { taskBlockAction, taskBlockState } from "./maintenanceBlock";

const block = { blockFromDate: "2026-12-20", blockToDate: "2026-12-27" };

describe("taskBlockState", () => {
  it("says nothing without a block", () => {
    expect(taskBlockState({ status: "OPEN" }, "2026-12-27")).toBeNull();
  });

  it("is off sale through the block's last day, and back on sale the day after", () => {
    expect(taskBlockState({ status: "OPEN", ...block }, "2026-12-27")).toMatchObject({ active: true });
    const over = taskBlockState({ status: "IN_PROGRESS", ...block }, "2026-12-28");
    expect(over).toMatchObject({ active: false, expiredOpen: true });
    expect(over?.text).toContain("27 Dec 2026");
  });

  it("does not call a block still to come, or a finished task's, a blocked room", () => {
    expect(taskBlockState({ status: "OPEN", ...block }, "2026-12-19")).toMatchObject({ active: false, expiredOpen: false });
    expect(taskBlockState({ status: "DONE", ...block }, "2026-12-28")).toMatchObject({ active: false, expiredOpen: false });
  });
});

describe("taskBlockAction", () => {
  const today = "2026-12-27";
  const block = { blockId: "b", blockFromDate: "2026-12-24", blockToDate: "2026-12-28" };
  it("offers a block while there is none or the old one has run out", () => {
    expect(taskBlockAction({ status: "OPEN", blockId: null, blockFromDate: null, blockToDate: null }, today)).toBe("block");
    expect(taskBlockAction({ status: "IN_PROGRESS", ...block, blockToDate: "2026-12-26" }, today)).toBe("block");
  });
  it("extends the one that is running or still to come", () => {
    expect(taskBlockAction({ status: "OPEN", ...block }, today)).toBe("extend");
    expect(taskBlockAction({ status: "OPEN", ...block, blockFromDate: "2026-12-28" }, today)).toBe("extend");
  });
  it("offers nothing on a finished task", () => {
    expect(taskBlockAction({ status: "DONE", blockId: null, blockFromDate: null, blockToDate: null }, today)).toBeNull();
  });
});
