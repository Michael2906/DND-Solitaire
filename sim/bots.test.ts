// Michael's four strategy checks: hand-built positions where a good player has a clear best move.
import { describe, expect, it } from "vitest";
import { type Card, type GameState, newGame, revealJokers } from "../src/game";
import { hashSeed, nextRandom } from "../src/rng";
import { makeStrategist } from "./bots";

const c = (id: string): Card =>
  id.startsWith("JK") ? { id, kind: "joker" } : { id, kind: "suited", rank: id.slice(0, -1) as never, suit: id.slice(-1) as never };

/** First 4 = the room, the rest = the deck (top first). Plenty of deck so it's never the last room. */
function position(order: string[], extra: Partial<GameState> = {}): GameState {
  const cards = order.map(c);
  return revealJokers({ ...newGame("t"), deck: cards.slice(4), room: cards.slice(0, 4).map((card) => ({ card })), rooms: 1, interactions: 0, log: [], ...extra });
}

const FILLER = ["9♠", "K♣", "Q♠", "J♣", "10♠", "8♣", "7♠", "A♣", "6♠", "5♣", "K♠", "4♠"];

/** A deck you can beat. In a hopeless one every choice looks the same to the bot. */
const WINNABLE = ["9♥", "K♣", "8♦", "4♠", "8♥", "6♣", "7♥", "9♦", "J♣", "5♠"];

/** Let the bot play out the current room; return the state when the next room starts. */
function playRoom(start: GameState): GameState {
  const bot = makeStrategist(300);
  let r = hashSeed("bot test"); // the same luck every time, so a pass is never a fluke
  const random = () => {
    let v: number;
    [v, r] = nextRandom(r);
    return v;
  };
  let s = start;
  while (s.status === "playing" && s.rooms === start.rooms) s = bot(s, random);
  return s;
}

const heals = (s: GameState) => s.log.filter((l) => l.startsWith("You drink"));

describe("bot strategy checks", () => {
  it("1. doesn't waste a potion at near-full health: carries it, or drinks after the fights", () => {
    const end = playRoom(position(["8♥", "3♣", "2♣", "9♦", ...FILLER], { health: 18 }));
    for (const line of heals(end)) expect(Number(line.match(/heal (\d+)/)![1])).toBeGreaterThanOrEqual(7);
  });

  it("2. fights first, then drinks, so no healing is lost; and carries a potion forward", () => {
    // 12 health, two potions and two bad guys. Drinking first would waste healing.
    const end = playRoom(position(["7♥", "5♠", "6♣", "10♥", ...FILLER], { health: 12 }));
    for (const line of heals(end)) {
      const [, value] = line.match(/drink (\d+)/)!;
      expect(line).toContain(`heal ${value}`); // full value, nothing over 20
    }
    expect(end.room[0].card.id).toMatch(/♥$/); // the carried-over card is a potion
  });

  it("3. fights the big bad guy first, so the one weapon works on the small one too", () => {
    const start = position(["3♣", "Q♠", "5♥", "6♥", ...WINNABLE], { health: 12 });
    start.weapon = { card: c("10♦"), label: "10♦", value: 10, lastFought: null };
    const end = playRoom(start);
    const fights = end.log.filter((l) => l.startsWith("You fight") && l.includes("weapon"));
    expect(fights[0]).toContain("Q♠"); // never spent on the small one first
    expect(end.health).toBeGreaterThanOrEqual(12);
  });

  it("4. leaves a mimic copying a big bad guy as the leftover, so it shuffles away unfought", () => {
    // The joker copies K♠ (next card). Leaving it: no K damage, 4 fresh cards next room.
    const end = playRoom(position(["JK1", "2♥", "3♥", "4♦", ...["K♠", ...FILLER.filter((x) => x !== "K♠")]], { health: 14 }));
    expect(end.discard.map((x) => x.id)).not.toContain("JK1");
    expect(end.log.join(" ")).toMatch(/leftover mimic/);
  });
});
