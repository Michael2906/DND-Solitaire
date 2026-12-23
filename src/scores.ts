// Local run history + the competition ranking from the rules:
// defeating the BBEG AND escaping beats everything; then any escape beats any death;
// fewer rooms wins among escapes (and among BBEG slayers); more rooms wins among deaths.

import type { PackId } from "./game";

export interface Run {
  name: string;
  pack?: PackId; // optional: runs saved before there were other strongholds don't have it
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

export const clearRuns = (): void => localStorage.removeItem(KEY);

/** A BBEG defeat only counts if you also escaped. */
export function isSlayer(r: Run): boolean {
  return r.won && !!r.slewBBEG;
}

export function compareRuns(a: Run, b: Run): number {
  if (isSlayer(a) !== isSlayer(b)) return isSlayer(a) ? -1 : 1;
  if (a.won !== b.won) return a.won ? -1 : 1;
  return a.won ? a.rooms - b.rooms : b.rooms - a.rooms;
}
