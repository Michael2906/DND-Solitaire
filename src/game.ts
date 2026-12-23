// The rules engine. Pure functions over a plain state object: no DOM, no Math.random.
// Every action returns a NEW state, so the UI can just re-render whatever comes back.

import { hashSeed, shuffleSeeded } from "./rng";

export const MAX_HEALTH = 20;
/** A joker with nothing left to copy becomes the BBEG. */
export const BBEG_VALUE = 15;

export type Suit = "♠" | "♣" | "♦" | "♥";
export type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A";

export type Card =
  | { id: string; kind: "suited"; suit: Suit; rank: Rank }
  /** `fused` is the other joker, once the two have become the BBEG for good. It stays one card, even back in the deck. */
  | { id: string; kind: "joker"; fused?: Card };

export type Role = "badGuy" | "weapon" | "potion";

export type DamageType = "slashing" | "piercing" | "bludgeoning" | "holy";

/** Damage type of each weapon, by power. */
export const WEAPON_TYPES: Record<number, DamageType> = {
  2: "piercing", // dagger
  3: "slashing", // whip
  4: "piercing", // spear
  5: "slashing", // axe
  6: "piercing", // bow
  7: "bludgeoning", // warhammer
  8: "bludgeoning", // storm staff
  9: "slashing", // longsword
  10: "holy", // greatsword
};

/** Every bad guy is either weak to one damage type or resists one. */
export interface Trait {
  kind: "weak" | "resists";
  type: DamageType;
}

const weak = (type: DamageType): Trait => ({ kind: "weak", type });
const resists = (type: DamageType): Trait => ({ kind: "resists", type });

/** One of each pair is weak and the other resists, so neither suit is the easy one. */
const TRAITS: Record<string, Trait> = {
  "2♠": weak("piercing"), // Cave Bat
  "2♣": resists("bludgeoning"), // Slime
  "3♠": resists("piercing"), // Rattling Skull
  "3♣": weak("slashing"), // Sewer Rat
  "4♠": resists("slashing"), // Weepy Ghost
  "4♣": weak("slashing"), // Mushroom Man
  "5♠": resists("slashing"), // Imp
  "5♣": weak("bludgeoning"), // Goblin
  "6♠": weak("piercing"), // Floating Eye
  "6♣": resists("piercing"), // Giant Spider
  "7♠": weak("bludgeoning"), // Skeleton
  "7♣": resists("bludgeoning"), // Man-Eating Plant
  "8♠": weak("slashing"), // Mummy
  "8♣": resists("bludgeoning"), // Dire Wolf
  "9♠": weak("piercing"), // Bog Witch
  "9♣": resists("bludgeoning"), // Orc Brute
  "10♠": weak("piercing"), // Vampire
  "10♣": resists("bludgeoning"), // Cyclops
  "J♠": resists("slashing"), // Headless Knight
  "J♣": weak("bludgeoning"), // Minotaur
  "Q♠": resists("piercing"), // Banshee Queen
  "Q♣": weak("slashing"), // Gorgon Queen
  "K♠": weak("bludgeoning"), // Lich King
  "K♣": resists("slashing"), // Troll King
  "A♠": resists("piercing"), // Grim Reaper
  "A♣": weak("piercing"), // Ancient Dragon
};
const BBEG_TRAIT = weak("holy");

/** A card sitting in the current room. A joker carries the card it is mimicking. */
export interface RoomCard {
  card: Card;
  /** For a joker: the card it copied, or null if there was nothing left to copy (it is the BBEG). */
  mimicOf?: Card | null;
}

/** The physical card(s) behind a room card: two for a fused BBEG. */
export function cardsOf(rc: RoomCard): Card[] {
  if (!isFused(rc.card)) return [rc.card];
  const { fused, ...joker } = rc.card;
  return [joker, fused];
}

/** Both jokers in one: permanently the BBEG. */
export function isFused(card: Card): card is { id: string; kind: "joker"; fused: Card } {
  return card.kind === "joker" && card.fused !== undefined;
}

export interface Weapon {
  card: Card; // the diamond (or a joker mimicking one)
  label: string; // e.g. "7♦" or "Mimic 7♦"
  value: number;
  /** The weakest bad guy this weapon has fought; null = never used (fresh). Fighting never makes a weapon sharper. */
  lastFought: number | null;
}

export type Status = "playing" | "won" | "lost";

export interface GameState {
  seed: string;
  rng: number;
  health: number;
  deck: Card[]; // index 0 = top
  room: RoomCard[];
  /** The one weapon you can carry. */
  weapon: Weapon | null;
  /** True once a potion has been drunk in this room: any more do nothing. */
  potionUsed: boolean;
  discard: Card[];
  /** Rooms entered so far (fled rooms count — you still walked through them). */
  rooms: number;
  /** Cards taken out of the current room so far. */
  interactions: number;
  /** True when the PREVIOUS room was fled, so this one can't be. */
  fledLastRoom: boolean;
  status: Status;
  /** Fought the BBEG and survived. Tops the competition only if the run also escapes. */
  slewBBEG: boolean;
  log: string[];
}

const BLACK_RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const RED_RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10"];

/** 26 black bad guys + 9 diamonds + 9 hearts + 2 jokers = 46 cards. */
export function createDeck(): Card[] {
  const cards: Card[] = [];
  for (const suit of ["♠", "♣"] as const)
    for (const rank of BLACK_RANKS) cards.push({ id: rank + suit, kind: "suited", suit, rank });
  for (const suit of ["♦", "♥"] as const)
    for (const rank of RED_RANKS) cards.push({ id: rank + suit, kind: "suited", suit, rank });
  cards.push({ id: "JK1", kind: "joker" }, { id: "JK2", kind: "joker" });
  return cards;
}

export function rankValue(rank: Rank): number {
  return { J: 11, Q: 12, K: 13, A: 14 }[rank as "J"] ?? Number(rank);
}

/** The card that actually counts: a joker's copy, or the card itself. */
export function effective(rc: RoomCard): Card | null {
  return rc.card.kind === "joker" ? (rc.mimicOf ?? null) : rc.card;
}

/** A joker that had nothing to copy, or two jokers fused together. */
export function isBBEG(rc: RoomCard): boolean {
  return rc.card.kind === "joker" && rc.mimicOf === null;
}

/** Role of a card in the room, counting the BBEG as a bad guy. */
export function roomRole(rc: RoomCard): Role | null {
  return isBBEG(rc) ? "badGuy" : roleOf(effective(rc));
}

/** Value of a card in the room (the BBEG is 15). */
export function roomValue(rc: RoomCard): number {
  return isBBEG(rc) ? BBEG_VALUE : valueOf(effective(rc));
}

export function roleOf(card: Card | null): Role | null {
  if (!card || card.kind === "joker") return null;
  if (card.suit === "♠" || card.suit === "♣") return "badGuy";
  return card.suit === "♦" ? "weapon" : "potion";
}

export function valueOf(card: Card | null): number {
  return card && card.kind === "suited" ? rankValue(card.rank) : 0;
}

export function cardLabel(card: Card): string {
  return card.kind === "joker" ? "Joker" : card.rank + card.suit;
}

/** What a bad guy in the room is weak to or resists. A mimic takes after the card it copied. */
export function traitOf(rc: RoomCard): Trait | null {
  if (isBBEG(rc)) return BBEG_TRAIT;
  const card = effective(rc);
  return card ? (TRAITS[cardLabel(card)] ?? null) : null;
}

/** How a weapon of this type fares against a bad guy. */
export function matchup(type: DamageType, rc: RoomCard): Trait["kind"] | null {
  const trait = traitOf(rc);
  return trait?.type === type ? trait.kind : null;
}

/** The weapon's power against this bad guy: half, rounded down, if the bad guy resists it. */
export function powerAgainst(weapon: Weapon, rc: RoomCard): number {
  return matchup(WEAPON_TYPES[weapon.value], rc) === "resists" ? Math.floor(weapon.value / 2) : weapon.value;
}

/** Can this weapon be used on this bad guy? A worn weapon only works on weaker ones, unless it hits a weakness. */
export function canUse(weapon: Weapon, rc: RoomCard): boolean {
  return weapon.lastFought === null || roomValue(rc) < weapon.lastFought || matchup(WEAPON_TYPES[weapon.value], rc) === "weak";
}

// ---------------------------------------------------------------- setup

export function newGame(seed: string): GameState {
  const [deck, rng] = shuffleSeeded(createDeck(), hashSeed(seed));
  let state: GameState = {
    seed,
    rng,
    health: MAX_HEALTH,
    deck,
    room: [],
    weapon: null,
    potionUsed: false,
    discard: [],
    rooms: 0,
    interactions: 0,
    fledLastRoom: false,
    status: "playing",
    slewBBEG: false,
    log: [],
  };
  state = fillRoom(state, false);
  return addLog(state, `Room 1. You wake in a cell with ${MAX_HEALTH} health and nothing else.`);
}

/** Deal cards from the top until the room holds 4 (or the deck runs out), then reveal any jokers. */
function fillRoom(state: GameState, fledLastRoom: boolean): GameState {
  const deck = [...state.deck];
  const room = [...state.room];
  while (room.length < 4 && deck.length > 0) room.push({ card: deck.shift()! });
  return revealJokers({ ...state, deck, room, rooms: state.rooms + 1, interactions: 0, potionUsed: false, fledLastRoom });
}

/**
 * Once the room is fully dealt, a joker becomes a copy of the top card of the deck: a preview
 * of the next card coming. If that top card is the other joker, the deck is shuffled and it tries
 * again. With no real card left in the deck there is nothing to copy: the joker becomes the BBEG.
 * Two jokers in one room would become the same thing, so they fuse into one BBEG instead, and the
 * next card is dealt to fill the gap. Once fused they stay the BBEG.
 */
export function revealJokers(state: GameState): GameState {
  const jokers = state.room.filter((rc) => rc.card.kind === "joker");
  if (!jokers.length) return state;
  if (jokers.length > 1) {
    const [nextCard, ...deck] = state.deck;
    const room = state.room.flatMap((rc): RoomCard[] => {
      if (rc === jokers[0]) return [{ card: { id: rc.card.id, kind: "joker", fused: jokers[1].card }, mimicOf: null }];
      if (rc === jokers[1]) return nextCard ? [{ card: nextCard }] : [];
      return [rc];
    });
    return addLog({ ...state, deck, room }, `Two mimics in one room! They fuse into the BBEG (${BBEG_VALUE})!`);
  }
  if (isFused(jokers[0].card)) {
    if (isBBEG(jokers[0])) return state; // carried over from the last room
    // Fled earlier and dealt again.
    const room = state.room.map((rc) => (rc === jokers[0] ? { card: rc.card, mimicOf: null } : rc));
    return addLog({ ...state, room }, `The BBEG (${BBEG_VALUE}) has found you again!`);
  }
  let deck = state.deck;
  let rng = state.rng;
  let next = state;
  if (deck.some((c) => c.kind !== "joker")) {
    while (deck[0].kind === "joker") {
      [deck, rng] = shuffleSeeded(deck, rng);
      next = addLog(next, "The mimic tries to copy the other mimic. The deck is shuffled.");
    }
  }
  const top = deck.find((c) => c.kind !== "joker") ?? null; // deck[0], or null when nothing real is left
  const room = state.room.map((rc) => (rc === jokers[0] ? { card: rc.card, mimicOf: top } : rc));
  if (!top) next = addLog(next, `Nothing is left to copy. The mimic swells into the BBEG (${BBEG_VALUE})!`);
  return { ...next, deck, rng, room };
}

// ---------------------------------------------------------------- queries

/** In the last room (deck empty) every card must be dealt with; otherwise all but one. */
export function interactionsNeeded(state: GameState): number {
  return state.deck.length === 0 ? state.interactions + state.room.length : 3;
}

export function canFlee(state: GameState): boolean {
  return state.status === "playing" && !state.fledLastRoom && state.interactions === 0 && state.deck.length > 0;
}

/** The strongest bad guy a weapon can still fight: 15 (anything) when fresh, then one less than its last fight. */
export function durability(weapon: Weapon): number {
  return weapon.lastFought === null ? BBEG_VALUE : weapon.lastFought - 1;
}

/** Is there a weapon in hand that may be used on this card? (Otherwise it's bare hands.) */
export function canUseWeapon(state: GameState, rc: RoomCard): boolean {
  return roomRole(rc) === "badGuy" && state.weapon !== null && canUse(state.weapon, rc);
}

// ---------------------------------------------------------------- actions

export function flee(state: GameState): GameState {
  if (!canFlee(state)) return state;
  // Put the room's cards on the bottom. A joker turns back into a joker and the deck is shuffled,
  // but a fused BBEG stays the BBEG and simply goes to the bottom with the rest.
  const hadJoker = state.room.some((rc) => rc.card.kind === "joker" && !isFused(rc.card));
  let deck = [...state.deck, ...state.room.map((rc) => rc.card)];
  let rng = state.rng;
  if (hadJoker) [deck, rng] = shuffleSeeded(deck, rng);
  let next: GameState = { ...state, deck, rng, room: [] };
  next = addLog(next, hadJoker ? "You flee. The mimic slips back into the deck, which gets shuffled." : "You flee to another room.");
  next = fillRoom(next, true);
  return addLog(next, `Room ${next.rooms}. Too exhausted to flee again yet.`);
}

/**
 * Deal with one card in the room.
 * Bad guy: `withWeapon` uses the weapon in your hand; leave it out to fight bare-handed.
 * Weapon: replaces the one in your hand. Potion: only the first one in each room heals.
 */
export function interact(state: GameState, roomIndex: number, withWeapon = false): GameState {
  if (state.status !== "playing") return state;
  const rc = state.room[roomIndex];
  if (!rc) return state;

  const card = effective(rc);
  const role = roomRole(rc);
  const value = roomValue(rc);
  const bbeg = isBBEG(rc);
  const name = bbeg ? "the BBEG" : rc.card.kind === "joker" ? `the mimic (${cardLabel(card!)})` : cardLabel(rc.card);
  const held = state.weapon;

  let next: GameState = { ...state, room: state.room.filter((_, i) => i !== roomIndex), interactions: state.interactions + 1 };

  if (role === "badGuy") {
    let damage = value;
    if (withWeapon) {
      if (!held || !canUseWeapon(state, rc)) return state; // illegal choice: ignore
      damage = Math.max(0, value - powerAgainst(held, rc));
      // Hitting a weakness with a worn weapon mustn't make it sharper again.
      next.weapon = { ...held, lastFought: Math.min(value, held.lastFought ?? value) };
      const type = WEAPON_TYPES[held.value];
      const how = { weak: ` It is weak to ${type} damage!`, resists: ` It resists ${type} damage, which halves your weapon's power.` };
      const match = matchup(type, rc);
      next = addLog(next, `You fight ${name} with your ${held.label} weapon and take ${damage} damage.${match ? how[match] : ""}`);
    } else {
      next = addLog(next, `You fight ${name} bare-handed and take ${damage} damage.`);
    }
    next.health = Math.max(0, next.health - damage);
    next.discard = [...next.discard, ...cardsOf(rc)];
    if (bbeg && next.health > 0) {
      next.slewBBEG = true;
      next = addLog(next, "The BBEG falls! Your captor is defeated.");
    }
  } else if (role === "potion") {
    const heal = state.potionUsed ? 0 : Math.min(MAX_HEALTH - state.health, value);
    next.health += heal;
    next.potionUsed = true;
    next.discard = [...next.discard, ...cardsOf(rc)];
    next = addLog(next, state.potionUsed ? `You pour out ${name}. Only one potion per room heals you.` : `You drink ${name} and heal ${heal}.`);
  } else {
    const label = rc.card.kind === "joker" ? `Mimic ${cardLabel(card!)}` : cardLabel(rc.card);
    next.weapon = { card: rc.card, label, value, lastFought: null };
    if (held) next.discard = [...next.discard, held.card];
    next = addLog(next, `You pick up ${name} (power ${value})${held ? ` and drop your ${held.label}` : ""}.`);
  }

  next = dropUselessWeapon(next);

  if (next.health <= 0) return addLog({ ...next, status: "lost" }, `You fall in room ${next.rooms}.`);
  if (next.deck.length === 0 && next.room.length === 0) return addLog({ ...next, status: "won" }, `You escape the stronghold in ${next.rooms} rooms!`);

  // Room cleared? Leftover card carries over; deal fresh cards around it.
  if (next.interactions >= interactionsNeeded(state)) {
    // A leftover mimic doesn't carry over: it is shuffled back in and a full 4 are dealt.
    // A fused BBEG is a regular card by now, so it follows you.
    if (next.room.length === 1 && next.room[0].card.kind === "joker" && !isFused(next.room[0].card)) {
      const [deck, rng] = shuffleSeeded([...next.deck, ...cardsOf(next.room[0])], next.rng);
      next = addLog({ ...next, deck, rng, room: [] }, "The leftover mimic slips back into the deck, which gets shuffled.");
    }
    next = fillRoom(next, false);
    next = addLog(next, `Room ${next.rooms}.`);
  }
  return next;
}

/**
 * A used weapon only works on bad guys weaker than its last fight, or weak to its damage type. Once
 * no such bad guy is left anywhere (deck or room), it is useless and gets thrown away.
 * A joker can only copy a card that is still in the deck, so it only matters to a holy weapon:
 * any joker could still become the BBEG.
 */
function dropUselessWeapon(state: GameState): GameState {
  const w = state.weapon;
  if (!w || w.lastFought === null) return state;
  const holy = WEAPON_TYPES[w.value] === "holy";
  const useful = [...state.deck.map((c): RoomCard => ({ card: c })), ...state.room].some((rc) => (holy && rc.card.kind === "joker") || (roomRole(rc) === "badGuy" && canUse(w, rc)));
  if (useful) return state;
  return addLog({ ...state, weapon: null, discard: [...state.discard, w.card] }, `Your ${w.label} weapon is too battered to matter any more. You toss it.`);
}

function addLog(state: GameState, line: string): GameState {
  return { ...state, log: [...state.log, line] };
}
