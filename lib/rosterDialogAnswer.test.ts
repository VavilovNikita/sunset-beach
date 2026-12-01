import { describe, expect, it } from "vitest";
import { rosterDialogAnswer } from "./rosterDialogAnswer";

describe("rosterDialogAnswer", () => {
  it("lets the answer act on the dialog that is still open", () => {
    expect(rosterDialogAnswer(3, 3, false)).toBe("apply");
    expect(rosterDialogAnswer(3, 3, true)).toBe("refusalInDialog");
  });

  it("touches no dialog once the asking one is closed", () => {
    expect(rosterDialogAnswer(3, null, false)).toBe("refreshOnly");
    expect(rosterDialogAnswer(3, null, true)).toBe("refusalAboveGrid");
  });

  it("touches no dialog opened since, the same shift's included", () => {
    expect(rosterDialogAnswer(3, 4, false)).toBe("refreshOnly");
    expect(rosterDialogAnswer(3, 4, true)).toBe("refusalAboveGrid");
  });

  it("answers what no dialog started above the grid", () => {
    expect(rosterDialogAnswer(null, null, false)).toBe("apply");
    expect(rosterDialogAnswer(null, 4, true)).toBe("refusalAboveGrid");
  });
});
