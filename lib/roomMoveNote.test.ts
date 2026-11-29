import { describe, expect, it } from "vitest";
import { announceRoomMove, listenForRoomMove } from "./roomMoveNote";

describe("room move note", () => {
  const heard = () => {
    const page = new EventTarget();
    const notes: string[] = [];
    const stop = listenForRoomMove((note) => notes.push(note), page);
    return { page, notes, stop };
  };

  it("passes the server's sentence on as it is", () => {
    const { page, notes } = heard();
    announceRoomMove("Moved from today; earlier nights stay in Room 101", page);
    expect(notes).toEqual(["Moved from today; earlier nights stay in Room 101"]);
  });

  it("says nothing when the response carried none", () => {
    const { page, notes } = heard();
    announceRoomMove(undefined, page);
    expect(notes).toEqual([]);
  });

  it("stops after the clean-up", () => {
    const { page, notes, stop } = heard();
    stop();
    announceRoomMove("Moved", page);
    expect(notes).toEqual([]);
  });
});
