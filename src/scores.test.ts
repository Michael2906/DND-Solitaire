import { expect, it } from "vitest";
import { compareRuns, type Run } from "./scores";

const run = (name: string, won: boolean, rooms: number, slewBBEG = false): Run => ({ name, seed: "s", won, rooms, health: 1, at: "", slewBBEG });

it("ranks: BBEG slayers who escaped first (fewest rooms), then escapes (fewest rooms), then deaths (most rooms)", () => {
  const runs = [
    run("deep death", false, 20),
    run("fast escape", true, 14),
    run("slow slayer", true, 19, true),
    run("early death", false, 3),
    run("fast slayer", true, 15, true),
    run("slow escape", true, 18),
    run("slayer who died", false, 25, true),
  ];
  expect(runs.sort(compareRuns).map((r) => r.name)).toEqual([
    "fast slayer",
    "slow slayer",
    "fast escape",
    "slow escape",
    "slayer who died", // beat the BBEG but didn't escape: just a death (ranked by rooms)
    "deep death",
    "early death",
  ]);
});
