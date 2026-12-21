// Tune the strategist's judgement: try combinations of weights and print win rates.
// Usage: npx tsx sim/tune.ts [games per combination]
import { newGame } from "../src/game";
import { type Judgement, makePlannerBot } from "./bots";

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
for (const flee of [6, 9, 12, 16, 99]) {
  const j = { potionWeight: 1, heldPotionWeight: 1.15, damageWeight: 1.2, dangerLine: 10, dangerWeight: 0 };
  const r = winRate(flee, j);
  rows.push([r, `flee ${flee}`]);
  console.log(`${r.toFixed(1).padStart(5)}%  flee if room costs ${flee}+`);
}
rows.sort((a, b) => b[0] - a[0]);
console.log("\nBest:", rows.slice(0, 3).map(([r, j]) => `${r.toFixed(1)}% ${j}`).join("\n      "));
