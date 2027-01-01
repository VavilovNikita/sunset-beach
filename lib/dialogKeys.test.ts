import { describe, expect, it } from "vitest";
import { fieldValue, hasTyped, tabTarget } from "./dialogKeys";

const field = (type: string, value: string, checked?: boolean) => ({ type, value, checked });

describe("hasTyped", () => {
  it("is about what differs from what the field held when it was entered", () => {
    expect(hasTyped([])).toBe(false);
    expect(hasTyped([[field("text", "Anna"), "Anna"]])).toBe(false);
    expect(hasTyped([[field("text", "Anna"), ""]])).toBe(true);
    expect(hasTyped([[field("select-one", "b"), "a"]])).toBe(true);
  });
  it("leaves out a search box and reads a checkbox by its tick", () => {
    expect(hasTyped([[field("search", "gina"), ""]])).toBe(false);
    expect(fieldValue(field("checkbox", "on", true))).toBe("true");
    expect(hasTyped([[field("checkbox", "on", true), "false"]])).toBe(true);
  });
});

describe("tabTarget", () => {
  it("wraps at both ends and leaves the steps between to the browser", () => {
    expect(tabTarget(2, 3, false)).toBe(0);
    expect(tabTarget(0, 3, true)).toBe(2);
    expect(tabTarget(1, 3, false)).toBeNull();
    expect(tabTarget(1, 3, true)).toBeNull();
  });
  it("comes in from the box itself or from the page beneath", () => {
    expect(tabTarget(-1, 3, false)).toBe(0);
    expect(tabTarget(-1, 3, true)).toBe(2);
    expect(tabTarget(-1, 0, false)).toBe(-1);
  });
});
