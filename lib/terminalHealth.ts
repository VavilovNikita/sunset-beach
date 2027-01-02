import type { TerminalHealth, TodayShiftState } from "@/lib/types";

// What to say above the Today board while arrivals can't be seen, or null. An unanswered check says nothing: it is not
// a silent terminal.
export function terminalProblem(health: TerminalHealth | null): string | null {
  if (health === null || health.healthy) return null;
  if (health.noActiveTerminal) return "No fingerprint terminal is active, so arrivals can't be seen here. Nobody is called late or missed.";
  const names = health.silentTerminals.join(", ");
  return `Not answering: ${names}. Until it does, arrivals can't be seen here and nobody is called late or missed.`;
}

// "Late" and "Missed" are said about a person only while every terminal answers; otherwise all that is known is that no
// punch was seen. The same rule as the late messages and the staff bot.
export function punchNotSeen(state: TodayShiftState, health: TerminalHealth | null): boolean {
  return terminalProblem(health) !== null && (state === "LATE" || state === "MISSED");
}
