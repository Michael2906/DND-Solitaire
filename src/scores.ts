// Local run history + the competition ranking from the rules:
// defeating the BBEG beats everything; then any escape beats any death;
// fewer rooms wins among escapes (and among BBEG slayers); more rooms wins among deaths.

export interface Run {
  name: string;
  seed: string;
  won: boolean;
  slewBBEG?: boolean; // optional: runs saved before the BBEG existed don't have it
  rooms: number;
  health: number;
  at: string;
}

const KEY = "stronghold-runs";

export function loadRuns(): Run[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveRun(run: Run): void {
  localStorage.setItem(KEY, JSON.stringify([...loadRuns(), run].slice(-200)));
}

export function compareRuns(a: Run, b: Run): number {
  if (!!a.slewBBEG !== !!b.slewBBEG) return a.slewBBEG ? -1 : 1;
  if (a.won !== b.won) return a.won ? -1 : 1;
  return a.won ? a.rooms - b.rooms : b.rooms - a.rooms;
}
