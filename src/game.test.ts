import { describe, expect, it } from "vitest";
import {
  type Card,
  type GameState,
  canFlee,
  canUseWeapon,
  cardsOf,
  createDeck,
  durability,
  flee,
  interact,
  interactionsNeeded,
  matchup,
  powerAgainst,
  traitOf,
  WEAPON_TYPES,
  MAX_HEALTH,
  isBBEG,
  newGame,
  revealJokers,
  roomRole,
  roomValue,
} from "./game";

// Helpers: build a deterministic game with a hand-picked deck order.
const c = (id: string): Card =>
  id.startsWith("JK")
    ? { id, kind: "joker" }
    : { id, kind: "suited", rank: id.slice(0, -1) as never, suit: id.slice(-1) as never };

function rigged(order: string[], extra: Partial<GameState> = {}): GameState {
  const g = newGame("test");
  // Re-deal from a fixed order: first 4 make the room, then jokers reveal like in a real deal.
  const cards = order.map(c);
  return revealJokers({ ...g, deck: cards.slice(4), room: cards.slice(0, 4).map((card) => ({ card })), rooms: 1, interactions: 0, log: [], ...extra });
}
const idx = (g: GameState, id: string) => g.room.findIndex((rc) => rc.card.id === id);

describe("deck", () => {
  it("has 46 cards: 26 bad guys, 9 weapons, 9 potions, 2 jokers, no red face cards or aces", () => {
    const d = createDeck();
    expect(d).toHaveLength(46);
    const ids = d.map((x) => x.id);
    expect(new Set(ids).size).toBe(46);
    for (const bad of ["J♥", "Q♥", "K♥", "A♥", "J♦", "Q♦", "K♦", "A♦"]) expect(ids).not.toContain(bad);
    expect(ids.filter((i) => i.endsWith("♠") || i.endsWith("♣"))).toHaveLength(26);
  });

  it("same seed, same game", () => {
    expect(newGame("abc").room).toEqual(newGame("abc").room);
    expect(newGame("abc").deck).toEqual(newGame("abc").deck);
  });

  it("starts with 4 cards in the room, 20 health, room 1", () => {
    const g = newGame("x");
    expect(g.room).toHaveLength(4);
    expect(g.health).toBe(MAX_HEALTH);
    expect(g.rooms).toBe(1);
  });
});

describe("bad guys", () => {
  it("bare-handed: take the full value; face cards are 11-14", () => {
    let g = rigged(["K♠", "2♥", "3♥", "4♥", "5♥", "6♥", "7♥"]);
    g = interact(g, idx(g, "K♠"));
    expect(g.health).toBe(7);
  });

  it("health never drops below 0, and hitting 0 loses", () => {
    let g = rigged(["A♠", "2♥", "3♥", "4♥", "5♥"], { health: 5 });
    g = interact(g, idx(g, "A♠"));
    expect(g.health).toBe(0);
    expect(g.status).toBe("lost");
  });

  it("weapon subtracts its value; never negative damage", () => {
    let g = rigged(["8♦", "10♠", "3♣", "2♥", "5♥", "6♠", "7♥"]);
    g = interact(g, idx(g, "8♦"));
    g = interact(g, idx(g, "10♠"), true);
    expect(g.health).toBe(18);
    g = interact(g, idx(g, "3♣"), true);
    expect(g.health).toBe(18); // 3 - 8 -> 0 damage
  });

  it("you can always choose bare hands, which leaves the weapon untouched", () => {
    let g = rigged(["7♦", "J♠", "2♠", "3♥", "5♠", "6♠"]);
    g = interact(g, idx(g, "7♦"));
    g = interact(g, idx(g, "2♠"));
    expect(g.health).toBe(18);
    expect(g.weapon?.lastFought).toBeNull();
    expect(durability(g.weapon!)).toBe(15);
  });

  it("a used weapon only works on strictly weaker bad guys, but keeps its full value", () => {
    let g = rigged(["5♦", "7♣", "7♠", "6♥", "3♠", "2♣", "4♥", "8♥"]);
    g = interact(g, idx(g, "5♦"));
    g = interact(g, idx(g, "7♣"), true); // 7-5 = 2
    expect(g.health).toBe(18);
    expect(interact(g, idx(g, "7♠"), true)).toBe(g); // equal is not weaker: refused
    expect(canUseWeapon(g, g.room[idx(g, "7♠")])).toBe(false);
    g = interact(g, idx(g, "7♠"));
    expect(g.health).toBe(11);
    expect(g.weapon).toMatchObject({ value: 5, lastFought: 7 });
    expect(durability(g.weapon!)).toBe(6);
    g = interact(g, idx(g, "3♠"), true);
    expect(g.health).toBe(11);
  });

  it("no weapon in hand: fighting with one is refused", () => {
    const g = rigged(["5♠", "7♣", "7♠", "6♥", "3♠"]);
    expect(interact(g, 0, true)).toBe(g);
  });

  it("the weapon is dropped once no weaker bad guy is left anywhere", () => {
    let g = rigged(["5♦", "3♠", "2♣", "9♥", "6♥", "7♥", "8♥"]);
    g = interact(g, idx(g, "5♦"));
    g = interact(g, idx(g, "3♠"), true);
    expect(g.weapon).not.toBeNull(); // the 2♣ is still out there
    g = interact(g, idx(g, "2♣"));
    expect(g.weapon).toBeNull();
  });
});

describe("damage types", () => {
  const armed = (id: string, value: number, lastFought: number | null = null) => ({ weapon: { card: c(id), label: id, value, lastFought } });
  const FAR = ["9♥", "8♥", "7♥", "A♠", "K♣", "2♠"];

  it("every bad guy has one weakness or resistance, 13 of each, and none to holy", () => {
    const traits = createDeck().filter((x) => x.kind === "suited" && "♠♣".includes(x.suit)).map((card) => traitOf({ card })!);
    expect(traits).toHaveLength(26);
    expect(traits.every(Boolean)).toBe(true);
    expect(traits.filter((t) => t.kind === "weak")).toHaveLength(13);
    expect(traits.some((t) => t.type === "holy")).toBe(false);
    expect(traitOf({ card: c("5♦") })).toBeNull();
    expect(traitOf({ card: c("5♥") })).toBeNull();
  });

  it("a worn weapon still hits a weakness, at full power, and doesn't get sharper", () => {
    // Longsword (slashing) worn down to 3; the Gorgon Queen (12) is weak to slashing.
    let g = rigged(["Q♣", "J♠", "2♥", "3♥", ...FAR], armed("9♦", 9, 4));
    expect(canUseWeapon(g, g.room[1])).toBe(false); // the Headless Knight is not
    g = interact(g, 0, true);
    expect(g.health).toBe(17);
    expect(g.weapon?.lastFought).toBe(4);
  });

  it("a fresh weapon wears down on a weakness like on anything else", () => {
    const g = interact(rigged(["8♠", "2♥", "3♥", "4♥", ...FAR], armed("5♦", 5)), 0, true);
    expect(g.weapon?.lastFought).toBe(8);
  });

  it("a resisted weapon has half its power, rounded down, and still follows durability", () => {
    // The Troll King (13) resists slashing: 9 becomes 4.
    const g = rigged(["K♣", "2♥", "3♥", "4♥", "9♥", "8♥", "7♥", "A♠", "2♠"], armed("9♦", 9));
    expect(powerAgainst(g.weapon!, g.room[0])).toBe(4);
    expect(interact(g, 0, true).health).toBe(11);
    const worn = { ...g, ...armed("9♦", 9, 13) };
    expect(interact(worn, 0, true)).toBe(worn);
  });

  it("the greatsword is holy, and the BBEG is weak only to holy", () => {
    expect(WEAPON_TYPES[10]).toBe("holy");
    const g = rigged(["JK1", "2♥", "3♥", "4♥"], armed("10♦", 10, 3));
    expect(matchup("holy", g.room[0])).toBe("weak");
    for (const type of ["slashing", "piercing", "bludgeoning"] as const) expect(matchup(type, g.room[0])).toBeNull();
    const end = interact(g, 0, true);
    expect(end.health).toBe(15);
    expect(end.slewBBEG).toBe(true);
    const plain = rigged(["JK1", "2♥", "3♥", "4♥"], armed("9♦", 9, 14));
    expect(canUseWeapon(plain, plain.room[0])).toBe(false); // worn, and not holy
  });

  it("a mimic shares the weakness of the card it copies", () => {
    const g = rigged(["JK1", "2♥", "3♥", "4♥", "K♠", "5♥"], armed("7♦", 7, 2));
    expect(matchup("bludgeoning", g.room[0])).toBe("weak");
    expect(interact(g, 0, true).health).toBe(14);
  });

  it("a worn weapon is kept while a bad guy weak to it is left", () => {
    const start = armed("9♦", 9, 5);
    expect(interact(rigged(["2♠", "2♥", "3♥", "4♥", "Q♣"], start), 0, true).weapon).not.toBeNull();
    expect(interact(rigged(["2♠", "2♥", "3♥", "4♥", "K♠"], start), 0, true).weapon).toBeNull();
  });

  it("a worn holy weapon is kept while a joker could still become the BBEG", () => {
    const deck = ["2♠", "2♥", "3♥", "4♥", "K♠", "5♥"];
    expect(interact(rigged([...deck, "JK1"], armed("10♦", 10, 5)), 0, true).weapon).not.toBeNull();
    expect(interact(rigged(deck, armed("10♦", 10, 5)), 0, true).weapon).toBeNull();
    expect(interact(rigged([...deck, "JK1"], armed("9♦", 9, 5)), 0, true).weapon).toBeNull();
  });
});

describe("potions and weapons", () => {
  it("potions heal, capped at 20", () => {
    let g = rigged(["9♥", "2♠", "3♠", "4♠", "5♠"], { health: 15 });
    g = interact(g, idx(g, "9♥"));
    expect(g.health).toBe(20);
  });

  it("only the first potion in a room heals; the rest are just discarded", () => {
    let g = rigged(["2♥", "5♥", "6♥", "9♠", "3♥", "7♠", "8♠", "K♠"], { health: 5 });
    g = interact(g, idx(g, "2♥"));
    expect(g.health).toBe(7);
    g = interact(g, idx(g, "5♥"));
    expect(g.health).toBe(7);
    expect(g.discard.map((x) => x.id)).toEqual(["2♥", "5♥"]);
    g = interact(g, idx(g, "6♥"));
    expect(g.health).toBe(7);
    expect(g.rooms).toBe(2);
    g = interact(g, idx(g, "3♥")); // a new room: potions work again
    expect(g.health).toBe(10);
  });

  it("drinking at full health still uses up the room's potion", () => {
    let g = rigged(["2♥", "5♥", "4♠", "9♠", "3♠"]);
    g = interact(g, idx(g, "2♥"));
    g = interact(g, idx(g, "4♠"));
    g = interact(g, idx(g, "5♥"));
    expect(g.health).toBe(16);
  });

  it("you carry one weapon: a new one replaces it, even a fresh or better one", () => {
    let g = rigged(["9♦", "3♦", "4♠", "5♠", "6♠"]);
    g = interact(g, idx(g, "9♦"));
    g = interact(g, idx(g, "3♦"));
    expect(g.weapon).toMatchObject({ value: 3, lastFought: null });
    expect(g.discard.map((x) => x.id)).toEqual(["9♦"]);
  });
});

describe("rooms", () => {
  it("after 3 interactions the 4th card carries over and 3 new cards are dealt", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♠", "6♠", "7♠", "8♠", "9♠"], { health: 10 });
    g = interact(g, 0);
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.rooms).toBe(2);
    expect(g.room.map((rc) => rc.card.id)).toEqual(["5♠", "6♠", "7♠", "8♠"]);
    expect(g.interactions).toBe(0);
  });

  it("flee: room goes to the bottom, 4 new cards, and you can't flee twice in a row", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♥", "6♠", "7♠", "8♠", "9♠", "10♠"]);
    g = flee(g);
    expect(g.room.map((rc) => rc.card.id)).toEqual(["6♠", "7♠", "8♠", "9♠"]);
    expect(g.deck.map((x) => x.id)).toEqual(["10♠", "2♥", "3♥", "4♥", "5♥"]);
    expect(canFlee(g)).toBe(false);
    expect(flee(g)).toBe(g);
  });

  it("can't flee after you start interacting", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♥", "6♠", "7♠", "8♠", "9♠"]);
    g = interact(g, 0);
    expect(canFlee(g)).toBe(false);
  });

  it("flee is open again after a cleared room", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♥", "6♠", "7♠", "8♠", "9♠", "10♠", "J♠", "Q♠"], { health: 5 });
    g = flee(g);
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.status).toBe("lost"); // 6 + 7 > 5 — just proves the state moves on
    let h = rigged(["2♥", "3♥", "4♥", "5♥", "2♠", "3♠", "4♠", "9♠", "10♠", "J♠", "Q♠"]);
    h = flee(h);
    h = interact(h, 0);
    h = interact(h, 0);
    h = interact(h, 0);
    expect(canFlee(h)).toBe(true);
  });

  it("last room: when the deck is empty you must clear every card, then you win", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♥"]);
    expect(canFlee(g)).toBe(false); // nothing to flee to
    g = interact(g, 0);
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.status).toBe("playing");
    g = interact(g, 0);
    expect(g.status).toBe("won");
  });
});

describe("jokers (mimics)", () => {
  const ids = (cards: Card[]) => cards.map((x) => x.id);

  it("reveals only after all 4 cards are dealt, copying the NEXT card coming (top of the deck)", () => {
    // Old rule would have copied 7♠ (dealt right after it). New rule: previews 9♣, the next card coming.
    const g = rigged(["JK1", "7♠", "2♥", "3♥", "9♣", "5♥"]);
    expect(g.room[0].mimicOf?.id).toBe("9♣");
    expect(g.deck[0].id).toBe("9♣"); // the real card is still there, coming next
    expect(interact(g, 0).health).toBe(11);
  });

  it("two jokers dealt together fuse into one BBEG and the next card fills the room", () => {
    const g = rigged(["JK1", "4♦", "JK2", "3♥", "9♣", "5♥"]);
    expect(ids(g.room.map((rc) => rc.card))).toEqual(["JK1", "4♦", "9♣", "3♥"]);
    expect(isBBEG(g.room[0])).toBe(true);
    expect(ids(cardsOf(g.room[0]))).toEqual(["JK1", "JK2"]);
    expect(roomValue(g.room[0])).toBe(15);
    expect(ids(g.deck)).toEqual(["5♥"]);
    expect(interactionsNeeded(g)).toBe(3);
  });

  it("beating the fused BBEG mid-game removes both jokers", () => {
    const g = interact(rigged(["JK1", "JK2", "4♦", "3♥", "9♣", "5♥"]), 0);
    expect(g.health).toBe(5);
    expect(g.slewBBEG).toBe(true);
    expect(ids(g.discard)).toEqual(["JK1", "JK2"]);
  });

  it("fleeing a fused BBEG puts it on the bottom, still the BBEG, without a shuffle", () => {
    const g = rigged(["JK1", "JK2", "4♦", "3♥", "9♣", "5♠", "6♠", "7♠", "8♠", "10♠"], { health: 20 });
    let h = flee(g);
    expect(ids(h.room.map((rc) => rc.card))).toEqual(["5♠", "6♠", "7♠", "8♠"]);
    expect(ids(h.deck)).toEqual(["10♠", "JK1", "9♣", "4♦", "3♥"]);
    expect(h.rng).toBe(g.rng);
    h = { ...h, health: 20 };
    for (let i = 0; i < 3; i++) h = { ...interact(h, 0), health: 20 };
    expect(ids(h.room.map((rc) => rc.card))).toEqual(["8♠", "10♠", "JK1", "9♣"]);
    expect(isBBEG(h.room[2])).toBe(true);
    expect(roomValue(h.room[2])).toBe(15);
    expect(h.log.join(" ")).not.toMatch(/shuffled/);
  });

  it("a fused BBEG left for last follows you like a regular card: no damage, no shuffle", () => {
    let g = rigged(["JK1", "JK2", "2♥", "3♥", "4♥", "5♥", "6♥", "7♥", "8♥", "9♥", "10♥"]);
    const rng = g.rng;
    for (let i = 0; i < 3; i++) g = interact(g, 1);
    expect(g.rooms).toBe(2);
    expect(ids(g.room.map((rc) => rc.card))).toEqual(["JK1", "5♥", "6♥", "7♥"]);
    expect(isBBEG(g.room[0])).toBe(true);
    expect(g.health).toBe(MAX_HEALTH);
    expect(g.rng).toBe(rng);
    for (let i = 0; i < 3; i++) g = interact(g, 1);
    g = interact(g, 0); // still there in room 3
    expect(g.health).toBe(5);
    expect(g.slewBBEG).toBe(true);
  });

  it("if the next card is the other joker, the deck is shuffled until it isn't", () => {
    const rest = ["5♠", "6♠", "7♠", "8♠", "9♠", "10♠", "J♠", "Q♠", "K♠", "A♠"];
    const g = rigged(["JK1", "2♥", "3♥", "4♥", "JK2", ...rest]);
    expect(g.deck[0].kind).not.toBe("joker");
    expect(g.room[0].mimicOf?.id).toBe(g.deck[0].id);
    expect(ids(g.deck).sort()).toEqual(["JK2", ...rest].sort()); // nothing lost
    expect(g.log.join(" ")).toMatch(/shuffled/);
  });

  it("with nothing real left to copy, the joker becomes the BBEG (bad guy, 15)", () => {
    const g = rigged(["JK1", "2♥", "3♥", "4♥", "JK2"]); // only the other joker is left: nothing copyable
    expect(isBBEG(g.room[0])).toBe(true);
    expect(roomRole(g.room[0])).toBe("badGuy");
    expect(roomValue(g.room[0])).toBe(15);
  });

  it("a joker in the last room (empty deck) is the BBEG", () => {
    const g = rigged(["JK1", "2♥", "3♥", "4♥"]);
    expect(isBBEG(g.room[0])).toBe(true);
  });

  it("both jokers with nothing to copy fuse into ONE BBEG", () => {
    let g = rigged(["JK1", "JK2", "3♥", "4♥"]);
    const bbegs = g.room.filter(isBBEG);
    expect(bbegs).toHaveLength(1);
    expect(ids(cardsOf(bbegs[0]))).toEqual(["JK1", "JK2"]);
    expect(roomValue(bbegs[0])).toBe(15);
    expect(g.room).toHaveLength(3);
    expect(g.log.join(" ")).toMatch(/fuse/);
    // Last room: clear all 3 (the fused BBEG is one interaction) and escape.
    g = interact(g, g.room.indexOf(bbegs[0]));
    expect(g.health).toBe(5);
    expect(ids(g.discard)).toEqual(expect.arrayContaining(["JK1", "JK2"]));
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.status).toBe("won");
    expect(g.slewBBEG).toBe(true);
  });

  it("beating the BBEG bare-handed costs 15 and marks the run", () => {
    let g = rigged(["JK1", "2♥", "3♥", "4♥"]);
    g = interact(g, 0);
    expect(g.health).toBe(5);
    expect(g.slewBBEG).toBe(true);
    g = interact(g, 0);
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.status).toBe("won");
    expect(g.slewBBEG).toBe(true);
  });

  it("a fresh weapon works on the BBEG", () => {
    let g = rigged(["JK1", "9♦", "3♥", "4♥"]);
    g = interact(g, 1);
    g = interact(g, 0, true);
    expect(g.health).toBe(14); // 15 - 9 = 6
    expect(g.slewBBEG).toBe(true);
  });

  it("dying to the BBEG does not count as defeating it", () => {
    let g = rigged(["JK1", "2♥", "3♥", "4♥"], { health: 15 });
    g = interact(g, 0);
    expect(g.status).toBe("lost");
    expect(g.slewBBEG).toBe(false);
  });

  it("a mimic weapon goes to your hand with the copied value", () => {
    let g = rigged(["JK1", "9♠", "3♥", "4♥", "6♦", "9♣"]);
    g = interact(g, 0);
    expect(g.weapon).toMatchObject({ value: 6, label: "Mimic 6♦" });
  });

  it("a joker left over after 3 interactions shuffles back in and 4 new cards are dealt", () => {
    const rest = ["5♠", "6♠", "7♠", "8♠", "9♠", "10♠"];
    let g = rigged(["JK1", "2♥", "3♥", "4♥", ...rest], { health: 10 });
    g = interact(g, 1);
    g = interact(g, 1);
    g = interact(g, 1); // only the joker is left
    expect(g.rooms).toBe(2);
    expect(g.room).toHaveLength(4);
    expect(ids([...g.room.map((rc) => rc.card), ...g.deck]).sort()).toEqual(["JK1", ...rest].sort());
    expect(g.log.join(" ")).toMatch(/leftover mimic/);
  });

  it("a normal leftover card still carries over with 3 new cards", () => {
    let g = rigged(["2♥", "3♥", "4♥", "5♠", "6♠", "7♠", "8♠"], { health: 10 });
    g = interact(g, 0);
    g = interact(g, 0);
    g = interact(g, 0);
    expect(g.room[0].card.id).toBe("5♠");
  });

  it("fleeing with a joker shuffles the deck and the joker reverts", () => {
    const rest = ["5♠", "6♠", "7♠", "8♠", "9♠", "10♠", "J♠", "Q♠", "K♠", "A♠"];
    const g = rigged(["JK1", "2♥", "3♥", "4♥", ...rest]);
    const h = flee(g);
    expect(ids([...h.room.map((rc) => rc.card), ...h.deck]).sort()).toEqual(["JK1", "2♥", "3♥", "4♥", ...rest].sort());
    expect(ids(h.deck.slice(-3))).not.toEqual(["2♥", "3♥", "4♥"]);
  });
});

describe("whole games", () => {
  it("a simple bot always finishes a game (won or lost), never gets stuck", () => {
    for (let s = 0; s < 300; s++) {
      let g = newGame(`bot-${s}`);
      for (let step = 0; step < 500 && g.status === "playing"; step++) {
        g = interact(g, 0);
      }
      expect(g.status).not.toBe("playing");
    }
  });
});
