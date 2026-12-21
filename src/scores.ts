// Local run history + the competition ranking from the rules:
// any escape beats any death; fewer rooms wins among escapes; more rooms wins among deaths.

export interface Run {
  name: string;
  seed: string;
  won: boolean;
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
  if (a.won !== b.won) return a.won ? -1 : 1;
  return a.won ? a.rooms - b.rooms : b.rooms - a.rooms;
}
