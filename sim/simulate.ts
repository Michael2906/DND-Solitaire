// Balance simulation: plays many seeded games per bot and prints win rates.
// Usage: npm run sim -- [games]   (default 2000 per bot)

import { type GameState, newGame } from "../src/game";
import { hashSeed, nextRandom } from "../src/rng";
import { type Bot, greedyBot, makePlannerBot, randomBot } from "./bots";

const GAMES = Number(process.argv[2] ?? 2000);

interface Result {
  won: boolean;
  rooms: number;
  health: number;
  flees: number;
  sawBBEG: boolean;
  slewBBEG: boolean;
  cleared: number; // fraction of the 46 cards dealt with
}

function run(bot: Bot, seed: string): Result {
  let state: GameState = newGame(seed);
  let r = hashSeed(seed + "/bot");
  const random = () => {
    let v: number;
    [v, r] = nextRandom(r);
    return v;
  };
  let flees = 0;
  let sawBBEG = false;
  for (let step = 0; step < 2000 && state.status === "playing"; step++) {
    const before = state;
    state = bot(state, random);
    if (state.log.slice(before.log.length).some((l) => l.startsWith("You flee"))) flees++;
    if (state.log.slice(before.log.length).some((l) => l.includes("BBEG ("))) sawBBEG = true;
    if (state === before) throw new Error(`bot made an illegal move on ${seed}`);
  }
  const gone = state.discard.length + state.weapons.length;
  return {
    won: state.status === "won",
    rooms: state.rooms,
    health: state.health,
    flees,
    sawBBEG,
    slewBBEG: state.slewBBEG,
    cleared: Math.min(1, gone / 46),
  };
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "-");
const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : "-");
const median = (xs: number[]) => {
  if (!xs.length) return "-";
  const s = [...xs].sort((a, b) => a - b);
  return String(s[Math.floor(s.length / 2)]);
};

const bots: [string, Bot][] = [
  ["Random", randomBot],
  ["Greedy (biggest bad guy first)", greedyBot],
  ["Planner, OLD weapon-hoarding scoring (first run)", makePlannerBot(99, "old")],
  ["Strategist, Michael's flee rule (flee only when the room is certain death)", makePlannerBot(99)],
  ["Strategist, comparison: also flees any room costing 9+", makePlannerBot(9)],
];

console.log(`DND Solitaire balance: ${GAMES} games per bot, same seeds for every bot\n`);
for (const [name, bot] of bots) {
  const t0 = Date.now();
  const results: Result[] = [];
  for (let i = 0; i < GAMES; i++) results.push(run(bot, `sim-${i}`));
  const wins = results.filter((r) => r.won);
  const losses = results.filter((r) => !r.won);
  const buckets = [0, 0, 0, 0];
  for (const l of losses) buckets[Math.min(3, Math.floor(l.cleared * 4))]++;
  console.log(`== ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  console.log(`  Win rate:            ${pct(wins.length, GAMES)}`);
  console.log(`  Rooms to escape:     avg ${avg(wins.map((w) => w.rooms))}, median ${median(wins.map((w) => w.rooms))}, best ${wins.length ? Math.min(...wins.map((w) => w.rooms)) : "-"}`);
  console.log(`  Health left on win:  avg ${avg(wins.map((w) => w.health))}`);
  console.log(`  Flees per game:      avg ${avg(results.map((r) => r.flees))}`);
  console.log(`  Deaths by deck cleared: 0-25% ${pct(buckets[0], losses.length)} | 25-50% ${pct(buckets[1], losses.length)} | 50-75% ${pct(buckets[2], losses.length)} | 75-100% ${pct(buckets[3], losses.length)}`);
  const saw = results.filter((r) => r.sawBBEG);
  console.log(`  BBEG appeared:       ${pct(saw.length, GAMES)} of games; slain + escaped in ${saw.filter((r) => r.slewBBEG && r.won).length} games (${pct(results.filter((r) => r.slewBBEG && r.won).length, GAMES)} of all)\n`);
}
