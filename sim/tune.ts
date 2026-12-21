// Tune the strategist's judgement: try combinations of weights and print win rates.
// Usage: npx tsx sim/tune.ts [games per combination]
import { newGame } from "../src/game";
import { DEFAULT_JUDGEMENT, type Judgement, makeDeepBot, makePlannerBot } from "./bots";

const N = Number(process.argv[2] ?? 300);

function winRate(flee: number, j: Judgement): number {
  let wins = 0;
  for (let i = 0; i < N; i++) {
    const bot = makePlannerBot(flee, j);
    let s = newGame(`tune-${i}`);
    while (s.status === "playing") s = bot(s, Math.random);
    if (s.status === "won") wins++;
  }
  return (100 * wins) / N;
}

const rows: [number, string][] = [];
// Two-room "deep" bot (slow: about 6 minutes per 600 games), Michael's rule (99) and flee 9+.
// Result 2026-12-21, 600 games: deep + Michael's rule 65.2%, deep + flee 9+ 66.5%.
for (const [name, mk] of [
  ["deep, Michael's rule", () => makeDeepBot(99)],
  ["deep, flee 9+", () => makeDeepBot(9)],
] as const) {
  let wins = 0;
  const t = Date.now();
  for (let i = 0; i < N; i++) {
    const bot = mk();
    let s = newGame(`tune-${i}`);
    let r = i * 7919 + 1;
    const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
    while (s.status === "playing") s = bot(s, rand);
    if (s.status === "won") wins++;
  }
  console.log(`${((100 * wins) / N).toFixed(1).padStart(5)}%  ${name}  (${((Date.now() - t) / 1000).toFixed(0)}s)`);
}
rows.sort((a, b) => b[0] - a[0]);
console.log("\nBest:", rows.slice(0, 3).map(([r, j]) => `${r.toFixed(1)}% ${j}`).join("\n      "));
