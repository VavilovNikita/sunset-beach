// What a server's answer may still do on the roster grid. The shift's panel and the assign dialog can be closed
// while their request is running, so each opening has a number: `askedBy` is the dialog whose button asked (null
// for what no dialog started, the paperclip), `openNow` the one on screen when the answer arrives (null: none).
// An answer to a dialog that is gone neither opens nor closes anything - a success only refreshes the grid.
export type RosterDialogAnswer = "apply" | "refreshOnly" | "refusalInDialog" | "refusalAboveGrid";

export function rosterDialogAnswer(askedBy: number | null, openNow: number | null, refused: boolean): RosterDialogAnswer {
  const gone = askedBy !== null && askedBy !== openNow;
  if (!refused) return gone ? "refreshOnly" : "apply";
  return askedBy === null || gone ? "refusalAboveGrid" : "refusalInDialog";
}
