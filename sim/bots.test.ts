// Michael's four strategy checks: hand-built positions where a good player has a clear best move.
import { describe, expect, it } from "vitest";
import { type Card, type GameState, newGame, revealJokers } from "../src/game";
import { makePlannerBot } from "./bots";

const c = (id: string): Card =>
  id.startsWith("JK") ? { id, kind: "joker" } : { id, kind: "suited", rank: id.slice(0, -1) as never, suit: id.slice(-1) as never };

/** First 4 = the room, the rest = the deck (top first). Plenty of deck so it's never the last room. */
function position(order: string[], extra: Partial<GameState> = {}): GameState {
  const cards = order.map(c);
  return revealJokers({ ...newGame("t"), deck: cards.slice(4), room: cards.slice(0, 4).map((card) => ({ card })), rooms: 1, interactions: 0, log: [], ...extra });
}

const FILLER = ["9♠", "K♣", "Q♠", "J♣", "10♠", "8♣", "7♠", "A♣", "6♠", "5♣", "K♠", "4♠"];

/** Let the bot play out the current room; return the state when the next room starts. */
function playRoom(start: GameState): GameState {
  const bot = makePlannerBot(99); // never flee, so we see how it plays the room
  let s = start;
  while (s.status === "playing" && s.rooms === start.rooms) s = bot(s, Math.random);
  return s;
}

const heals = (s: GameState) => s.log.filter((l) => l.startsWith("You drink"));

describe("bot strategy checks", () => {
  it("1. doesn't waste a potion at near-full health; carries it instead", () => {
    // 18 health. Good play: take the 9♦, fight the 3♣ and 2♣, carry the 8♥ to the next room.
    const end = playRoom(position(["8♥", "3♣", "2♣", "9♦", ...FILLER], { health: 18 }));
    expect(heals(end)).toEqual([]);
    expect(end.room.map((rc) => rc.card.id)).toContain("8♥");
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

  it("3. uses the small weapon on small bad guys and keeps the big one fresh", () => {
    // Fresh 10♦ and 3♦. A 3♠ and a 2♣ in the room; kings and queens still to come.
    const start = position(["3♠", "2♣", "5♥", "6♥", ...FILLER], { health: 15 });
    start.weapons = [
      { card: c("10♦"), label: "10♦", value: 10, lastFought: null },
      { card: c("3♦"), label: "3♦", value: 3, lastFought: null },
    ];
    const end = playRoom(start);
    expect(end.weapons.find((w) => w.label === "10♦")?.lastFought).toBeNull();
  });

  it("4. leaves a mimic copying a big bad guy as the leftover, so it shuffles away unfought", () => {
    // The joker copies K♠ (next card). Leaving it: no K damage, 4 fresh cards next room.
    const end = playRoom(position(["JK1", "2♥", "3♥", "4♦", ...["K♠", ...FILLER.filter((x) => x !== "K♠")]], { health: 14 }));
    expect(end.discard.map((x) => x.id)).not.toContain("JK1");
    expect(end.log.join(" ")).toMatch(/leftover mimic/);
  });
});
