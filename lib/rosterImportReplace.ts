import type { RosterImportKeptEntry, RosterImportPreview, RosterImportResult } from "@/lib/types";

// Words for "Replace this month with the file" on the Excel schedule import. Pure, so the sentences
// the screen shows (and the dialog asks) are pinned by a test and no screen builds them by hand.

const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
];

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

// "N to add, N to remove, N unchanged, N kept"
export function replaceSummary(p: Pick<RosterImportPreview, "entriesToCreate" | "entriesToRemove" | "entriesUnchanged" | "kept">): string {
  return `${p.entriesToCreate} to add, ${p.entriesToRemove} to remove, ${p.entriesUnchanged} unchanged, ${p.kept.length} kept`;
}

// "Days 16-31 are not in the file (the sheet has no column for them): their shifts stay as they are."
export function missingDaysText(days: number[]): string {
  const runs: [number, number][] = [];
  for (const d of [...days].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && d === last[1] + 1) last[1] = d;
    else runs.push([d, d]);
  }
  const list = runs.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(", ");
  return days.length === 1
    ? `Day ${list} is not in the file (the sheet has no column for it): its shifts stay as they are.`
    : `Days ${list} are not in the file (the sheet has no column for them): their shifts stay as they are.`;
}

// How many people the file names: the mapped names' distinct accounts (two spellings of one person count once).
export function peopleInFile(names: RosterImportPreview["names"]): number {
  return new Set(names.filter((n) => n.mapped && n.employeeUserId).map((n) => n.employeeUserId)).size;
}

// "Replace Dec 2026 for N people: remove N shifts, add N?"
export function replaceQuestion(p: RosterImportPreview): string {
  const people = peopleInFile(p.names);
  return (
    `Replace ${MONTHS_LONG[p.month - 1].slice(0, 3)} ${p.year} for ${plural(people, "person", "people")}: ` +
    `remove ${plural(p.entriesToRemove, "shift", "shifts")}, add ${p.entriesToCreate}?`
  );
}

// "Replaced December 2026: N created, N removed, N unchanged, N kept"
export function replaceResultText(r: RosterImportResult): string {
  return `Replaced ${MONTHS_LONG[r.month - 1]} ${r.year}: ${r.created} created, ${r.removed} removed, ${r.unchanged} unchanged, ${r.kept} kept`;
}

// "× 20", or "no shifts this month" for a person whose row in the file is empty all month.
export function occurrencesLabel(occurrences: number): string {
  return occurrences === 0 ? "no shifts this month" : `× ${occurrences}`;
}

export function keptReasonLabel(reason: RosterImportKeptEntry["reason"]): string {
  if (reason === "LOCKED") return "Locked";
  return reason === "SICK_LEAVE" ? "Sick leave" : "Deactivated";
}
