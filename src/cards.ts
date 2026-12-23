// Cards, rooms and the state of a game, plus small helpers that abilities are built from.
// Nothing here knows about any particular stronghold: that's all in packs/.

import type { When } from "./packs/types";

export const MAX_HEALTH = 20;
/** A joker with nothing left to copy becomes the BBEG. */
export const BBEG_VALUE = 15;

/** Which stronghold (expansion pack) is being played. */
export type PackId = "castle" | "sunken";

export type Suit = "♠" | "♣" | "♦" | "♥";
export type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A";

export type Card =
  /** `set` is the stronghold it belongs to, which decides who or what it is. Left out for the original castle. */
  | { id: string; kind: "suited"; suit: Suit; rank: Rank; set?: PackId }
  /** `fused` is the other joker, once the two have become the BBEG for good. It stays one card, even back in the deck. */
  | { id: string; kind: "joker"; fused?: Card };

export type Role = "badGuy" | "weapon" | "potion";

export type DamageType = "slashing" | "piercing" | "bludgeoning" | "holy";

/** Every bad guy is either weak to one damage type or resists one. */
export interface Trait {
  kind: "weak" | "resists";
  type: DamageType;
}

export const weak = (type: DamageType): Trait => ({ kind: "weak", type });
export const resists = (type: DamageType): Trait => ({ kind: "resists", type });

/** A card sitting in the current room. A joker carries the card it is mimicking. */
export interface RoomCard {
  card: Card;
  /** For a joker: the card it copied, or null if there was nothing left to copy (it is the BBEG). */
  mimicOf?: Card | null;
  /** What abilities have added to (or taken off) its value while it has been in the room. */
  bonus?: number;
  /** For a weapon: a Cyclops got to it first, so it isn't fresh. */
  battered?: boolean;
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
  /** The stronghold it comes from. Left out for the original castle. */
  set?: PackId;
  /** Its once-per-weapon ability has been spent. */
  abilityUsed?: boolean;
  /** Its ability is waiting for the next fight. */
  charged?: boolean;
}

/** An ability that just went off, for the screen to show. */
export interface Trigger {
  id: string;
  name: string;
  when: When;
}

export type Status = "playing" | "won" | "lost";

export interface GameState {
  pack: PackId;
  seed: string;
  rng: number;
  health: number;
  deck: Card[]; // index 0 = top
  room: RoomCard[];
  /** The one weapon you can carry. */
  weapon: Weapon | null;
  /** True once a potion has been drunk in this room: any more do nothing. */
  potionUsed: boolean;
  /** Stunned: bad guys' abilities don't work for the rest of this room. */
  silenced: boolean;
  /** Something is stopping you from fleeing this room. */
  trapped: boolean;
  /** Potions won't heal in the next room. */
  dry: boolean;
  /** Monster abilities set off by the last action. */
  triggers: Trigger[];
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
export function createDeck(pack: PackId = "castle"): Card[] {
  const set = pack === "castle" ? {} : { set: pack };
  const cards: Card[] = [];
  for (const suit of ["♠", "♣"] as const)
    for (const rank of BLACK_RANKS) cards.push({ id: rank + suit, kind: "suited", suit, rank, ...set });
  for (const suit of ["♦", "♥"] as const)
    for (const rank of RED_RANKS) cards.push({ id: rank + suit, kind: "suited", suit, rank, ...set });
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

/** Value of a card in the room, counting what abilities have done to it. The BBEG is always 15. */
export function roomValue(rc: RoomCard): number {
  return isBBEG(rc) ? BBEG_VALUE : Math.max(0, baseValue(rc) + (rc.bonus ?? 0));
}

/** Value printed on the card. */
export function baseValue(rc: RoomCard): number {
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

/** The strongest bad guy a weapon can still fight: 15 (anything) when fresh, then one less than its last fight. */
export function durability(weapon: Weapon): number {
  return weapon.lastFought === null ? BBEG_VALUE : weapon.lastFought - 1;
}

// ---------------------------------------------------------------- building blocks for abilities

export const isFoe = (rc: RoomCard) => roomRole(rc) === "badGuy";
export const isPotion = (rc: RoomCard) => roomRole(rc) === "potion";
export const isWeapon = (rc: RoomCard) => roomRole(rc) === "weapon";
/** A bad guy whose value abilities can change: anyone but the BBEG. */
export const isMinion = (rc: RoomCard) => isFoe(rc) && !isBBEG(rc);
export const same = (a: RoomCard) => (b: RoomCard) => a.card.id === b.card.id;
export const others = (state: GameState, rc: RoomCard) => state.room.filter((x) => x.card.id !== rc.card.id);

/** Change the value of some cards in the room. Nothing changes the BBEG. */
export function adjust(state: GameState, by: number, who: (rc: RoomCard) => boolean): GameState {
  return { ...state, room: state.room.map((rc) => (who(rc) && !isBBEG(rc) ? { ...rc, bonus: (rc.bonus ?? 0) + by } : rc)) };
}

/** Take durability off the weapon in hand. */
export function wear(state: GameState, by: number): GameState {
  if (!state.weapon) return state;
  return { ...state, weapon: { ...state.weapon, lastFought: Math.max(1, durability(state.weapon) - by + 1) } };
}

export const hurt = (state: GameState, by: number): GameState => ({ ...state, health: Math.max(0, state.health - by) });
export const heal = (state: GameState, by: number): GameState => ({ ...state, health: Math.min(MAX_HEALTH, state.health + by) });

/** The weapon in hand is gone. */
export const loseWeapon = (state: GameState): GameState => (state.weapon ? { ...state, weapon: null, discard: [...state.discard, state.weapon.card] } : state);

/** The bad guy here worth the most, not counting the BBEG. */
export function strongest(state: GameState): RoomCard | null {
  return state.room.filter(isMinion).reduce<RoomCard | null>((a, b) => (a && roomValue(a) >= roomValue(b) ? a : b), null);
}
