// The rules engine. Pure functions over a plain state object: no DOM, no Math.random.
// Every action returns a NEW state, so the UI can just re-render whatever comes back.

import { MONSTER_ABILITIES, type MonsterAbility, WEAPON_ABILITIES, type WeaponAbility, type When } from "./abilities";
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
  seed: string;
  rng: number;
  health: number;
  deck: Card[]; // index 0 = top
  room: RoomCard[];
  /** The one weapon you can carry. */
  weapon: Weapon | null;
  /** True once a potion has been drunk in this room: any more do nothing. */
  potionUsed: boolean;
  /** The warhammer's Stun: bad guys' abilities don't work for the rest of this room. */
  silenced: boolean;
  /** Something is stopping you from fleeing this room. */
  trapped: boolean;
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

/** Value of a card in the room, counting what abilities have done to it. The BBEG is always 15. */
export function roomValue(rc: RoomCard): number {
  return isBBEG(rc) ? BBEG_VALUE : Math.max(0, baseValue(rc) + (rc.bonus ?? 0));
}

/** Value printed on the card. */
export function baseValue(rc: RoomCard): number {
  return isBBEG(rc) ? BBEG_VALUE : valueOf(effective(rc));
}

/** A monster's ability. A mimic has the ability of the card it copied; the BBEG has none. */
export function abilityOf(rc: RoomCard): MonsterAbility | null {
  const card = effective(rc);
  return card ? (MONSTER_ABILITIES[cardLabel(card)] ?? null) : null;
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
  const power = weapon.charged && (weapon.value === 2 || weapon.value === 4) ? weapon.value * 3 : weapon.value;
  return matchup(WEAPON_TYPES[weapon.value], rc) === "resists" ? Math.floor(power / 2) : power;
}

/** Can this weapon be used on this bad guy? A worn weapon only works on weaker ones, unless it hits a weakness. */
export function canUse(weapon: Weapon, rc: RoomCard): boolean {
  const aimed = weapon.charged && weapon.value === 6;
  return aimed || weapon.lastFought === null || roomValue(rc) < weapon.lastFought || matchup(WEAPON_TYPES[weapon.value], rc) === "weak";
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
    silenced: false,
    trapped: false,
    triggers: [],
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
export function fillRoom(state: GameState, fledLastRoom: boolean): GameState {
  const deck = [...state.deck];
  const room = [...state.room];
  const kept = room[0]?.card.id;
  while (room.length < 4 && deck.length > 0) room.push({ card: deck.shift()! });
  const next = revealJokers({ ...state, deck, room, rooms: state.rooms + 1, interactions: 0, potionUsed: false, silenced: false, fledLastRoom });
  return dropUselessWeapon(arrivals(next, kept));
}

// ---------------------------------------------------------------- monster abilities

/** Note that a card's ability went off, in the log and for the screen. */
function trigger(state: GameState, rc: RoomCard, what: string): GameState {
  const a = abilityOf(rc)!;
  return addLog({ ...state, triggers: [...state.triggers, { id: rc.card.id, name: a.name, when: a.when }] }, `${a.name}! ${what}`);
}

/** Change the value of some cards in the room. Nothing changes the BBEG. */
function adjust(state: GameState, by: number, who: (rc: RoomCard) => boolean): GameState {
  return { ...state, room: state.room.map((rc) => (who(rc) && !isBBEG(rc) ? { ...rc, bonus: (rc.bonus ?? 0) + by } : rc)) };
}

/** Take durability off the weapon in hand. */
function wear(state: GameState, by: number): GameState {
  if (!state.weapon) return state;
  return { ...state, weapon: { ...state.weapon, lastFought: Math.max(1, durability(state.weapon) - by + 1) } };
}

const isFoe = (rc: RoomCard) => roomRole(rc) === "badGuy";
const hurt = (state: GameState, by: number): GameState => ({ ...state, health: Math.max(0, state.health - by) });

/** "Dealt" abilities of the cards that just arrived, once the whole room is on the table. */
function arrivals(state: GameState, kept?: string): GameState {
  let next = state;
  for (const { card } of state.room) {
    const rc = next.room.find((x) => x.card.id === card.id)!;
    if (card.id === kept || abilityOf(rc)?.when !== "dealt") continue;
    const others = next.room.filter((x) => x !== rc);
    const has = (role: Role) => others.some((x) => roomRole(x) === role);
    const self = (x: RoomCard) => x.card.id === card.id;
    const potions = (x: RoomCard) => roomRole(x) === "potion";
    switch (cardLabel(effective(rc)!)) {
      case "3♣":
        if (has("potion")) next = trigger(adjust(next, -3, potions), rc, "Potions here heal 3 less.");
        break;
      case "5♣":
        if (has("weapon")) next = trigger(adjust(next, 2, self), rc, "The goblin arms itself: +2 damage.");
        break;
      case "6♠":
        next = trigger({ ...next, trapped: true }, rc, "You can't flee this room.");
        break;
      case "8♣":
        if (has("badGuy")) next = trigger(adjust(next, 2, self), rc, "The wolf has company: +2 damage.");
        break;
      case "9♠":
        if (has("potion")) next = trigger({ ...next, room: next.room.map((x) => (potions(x) ? { ...x, bonus: Math.floor(roomValue(x) / 2) - baseValue(x) } : x)) }, rc, "Potions here heal half.");
        break;
      case "10♣":
        if (has("weapon")) next = trigger({ ...next, room: next.room.map((x) => (roomRole(x) === "weapon" ? { ...x, battered: true } : x)) }, rc, "Weapons here drop to 9 durability.");
        break;
      case "Q♠":
        if (others.some((x) => isFoe(x) && !isBBEG(x))) next = trigger(adjust(next, 1, (x) => isFoe(x) && !self(x)), rc, "Other bad guys here get +1 damage.");
        break;
      case "K♠":
        if (next.weapon) next = trigger(wear(next, 3), rc, "Your weapon loses 3 durability.");
        break;
      case "A♣":
        if (has("potion")) next = trigger({ ...next, room: next.room.map((x) => (potions(x) ? { ...x, bonus: -baseValue(x) } : x)) }, rc, "Potions here boil dry and heal nothing.");
        break;
    }
  }
  return next;
}

/** "Watching" abilities: the cards still in the room react to what you just did. */
function watchers(state: GameState, did: "fight" | "drink" | "arm"): GameState {
  if (state.silenced) return state;
  let next = state;
  for (const rc of state.room) {
    const card = effective(rc);
    if (!card || abilityOf(rc)?.when !== "watching") continue;
    const grow = (by: number, what: string) => (next = trigger(adjust(next, by, (x) => x.card.id === rc.card.id), rc, what));
    const label = cardLabel(card);
    if (label === "5♠" && did === "arm") grow(3, "The imp wanted that: +3 damage.");
    if (label === "7♠" && did === "fight") grow(1, "The skeleton takes heart: +1 damage.");
    if (label === "7♣" && did === "fight") grow(-2, "The plant eats its fill: 2 less damage.");
    if (label === "K♣" && did === "drink") grow(3, "The troll heals too: +3 damage.");
  }
  return next;
}

/** "Last" abilities: this card is about to follow you into the next room. */
function leftForLast(state: GameState): GameState {
  const rc = state.room[0];
  if (!rc || state.silenced || abilityOf(rc)?.when !== "last") return state;
  switch (cardLabel(effective(rc)!)) {
    case "2♠":
      return trigger({ ...state, room: [], discard: [...state.discard, rc.card] }, rc, "The bat flies away.");
    case "2♣":
      return trigger(adjust(state, 3, () => true), rc, "The slime swells: +3 damage.");
    case "4♠":
      return trigger(hurt(state, 2), rc, "The ghost follows you. You lose 2 health.");
    case "6♣":
      return trigger({ ...state, trapped: true }, rc, "You can't flee the next room.");
    default: // 10♠
      return trigger(hurt(state, 3), rc, "The vampire feeds. You lose 3 health.");
  }
}

// ---------------------------------------------------------------- jokers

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
  return state.status === "playing" && !state.fledLastRoom && !state.trapped && state.interactions === 0 && state.deck.length > 0;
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
  return canFlee(state) ? leave(state, true) : state;
}

/** Leave the room as it stands. `tired` means you can't flee the next one. */
function leave(state: GameState, tired: boolean): GameState {
  // Put the room's cards on the bottom. A joker turns back into a joker and the deck is shuffled,
  // but a fused BBEG stays the BBEG and simply goes to the bottom with the rest.
  const hadJoker = state.room.some((rc) => rc.card.kind === "joker" && !isFused(rc.card));
  let next: GameState = { ...state, triggers: [], trapped: false };
  for (const rc of state.silenced ? [] : state.room) if (abilityOf(rc)?.when === "fled") next = trigger(hurt(next, 3), rc, "The minotaur catches you as you run. You lose 3 health.");
  if (next.health <= 0) return addLog({ ...next, status: "lost" }, `You fall in room ${next.rooms}.`);
  let deck = [...state.deck, ...state.room.map((rc) => rc.card)];
  let rng = state.rng;
  if (hadJoker) [deck, rng] = shuffleSeeded(deck, rng);
  next = addLog({ ...next, deck, rng, room: [] }, hadJoker ? "You flee. The mimic slips back into the deck, which gets shuffled." : "You flee to another room.");
  next = fillRoom(next, tired);
  return addLog(next, `Room ${next.rooms}.${tired ? " Too exhausted to flee again yet." : ""}`);
}

/** The held weapon's ability, if there's a weapon. */
export function weaponAbility(state: GameState): WeaponAbility | null {
  return state.weapon && WEAPON_ABILITIES[state.weapon.value];
}

/** Can the held weapon's ability be used right now? (A charged one can be put away again.) */
export function canUseAbility(state: GameState): boolean {
  const w = state.weapon;
  if (!w || w.abilityUsed || state.status !== "playing") return false;
  if (w.value === 3) return state.room.some((rc) => isFoe(rc) && !isBBEG(rc) && roomValue(rc) > 0);
  if (w.value === 7) return !state.silenced && state.room.some((rc) => abilityOf(rc));
  if (w.value === 8) return state.deck.length > 0;
  if (w.value === 9) return w.lastFought !== null;
  if (w.value === 10) return state.health < MAX_HEALTH;
  return true;
}

/** Use the held weapon's ability. Doesn't count as dealing with a card. */
export function useAbility(state: GameState): GameState {
  if (!canUseAbility(state)) return state;
  const w = state.weapon!;
  const { name, charge } = weaponAbility(state)!;
  if (charge) return { ...state, triggers: [], weapon: { ...w, charged: !w.charged } };
  const next: GameState = { ...state, triggers: [], weapon: { ...w, abilityUsed: true } };
  const heal = Math.min(6, MAX_HEALTH - state.health);
  switch (w.value) {
    case 3:
      return addLog(adjust(next, -2, isFoe), `${name}! Bad guys here do 2 less damage.`);
    case 7:
      return addLog({ ...next, silenced: true, trapped: false }, `${name}! Bad guys' abilities stop for this room.`);
    case 8:
      return leave(addLog(next, `${name}! You vanish in a flash of lightning.`), false);
    case 9:
      return addLog({ ...next, weapon: { ...next.weapon!, lastFought: null } }, `${name}! Your weapon is as good as new.`);
    default: // 10
      return addLog({ ...next, health: state.health + heal }, `${name}! You heal ${heal}.`);
  }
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

  let next: GameState = { ...state, room: state.room.filter((_, i) => i !== roomIndex), interactions: state.interactions + 1, triggers: [] };

  if (role === "badGuy") {
    const label = card && !state.silenced ? cardLabel(card) : ""; // whose "fought" ability applies
    let damage = value;
    if (withWeapon) {
      if (!held || !canUseWeapon(state, rc)) return state; // illegal choice: ignore
      damage = Math.max(0, value - powerAgainst(held, rc));
      const type = WEAPON_TYPES[held.value];
      const match = matchup(type, rc);
      // Hitting a weakness never harms the weapon, and neither does an aimed shot.
      const unharmed = match === "weak" || (held.charged && held.value === 6);
      next.weapon = { ...held, lastFought: unharmed ? held.lastFought : value, charged: false, abilityUsed: held.abilityUsed || held.charged };
      const how = { weak: ` It is weak to ${type} damage, so your weapon takes no wear!`, resists: ` It resists ${type} damage, which halves your weapon's power.` };
      next = addLog(next, `You fight ${name} with your ${held.label} weapon and take ${damage} damage.${match ? how[match] : ""}`);
    } else {
      if (label === "9♣") [damage, next] = [Math.max(0, damage - 2), trigger(next, rc, "The orc respects bare fists: 2 less damage.")];
      next = addLog(next, `You fight ${name} bare-handed and take ${damage} damage.`);
    }
    if (label === "A♠" && state.health > 10 && damage >= state.health) {
      damage = state.health - 1;
      next = trigger(next, rc, "The reaper leaves you with 1 health.");
    }
    next = hurt(next, damage);
    next.discard = [...next.discard, ...cardsOf(rc)];
    if (bbeg && next.health > 0) {
      next.slewBBEG = true;
      next = addLog(next, "The BBEG falls! Your captor is defeated.");
    }
    if (next.health > 0) next = aftermath(next, rc, label, withWeapon ? held : null);
  } else if (role === "potion") {
    const heal = state.potionUsed ? 0 : Math.min(MAX_HEALTH - state.health, value);
    next.health += heal;
    next.potionUsed = true;
    next.discard = [...next.discard, ...cardsOf(rc)];
    next = addLog(next, state.potionUsed ? `You pour out ${name}. It can't heal you in this room.` : `You drink ${name} and heal ${heal}.`);
    if (!state.potionUsed) next = watchers(next, "drink");
  } else {
    const label = rc.card.kind === "joker" ? `Mimic ${cardLabel(card!)}` : cardLabel(rc.card);
    next.weapon = { card: rc.card, label, value, lastFought: rc.battered ? 10 : null };
    if (held) next.discard = [...next.discard, held.card];
    next = addLog(next, `You pick up ${name} (power ${value})${held ? ` and drop your ${held.label}` : ""}.`);
    next = watchers(next, "arm");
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
    next = leftForLast({ ...next, trapped: false });
    if (next.health <= 0) return addLog({ ...next, status: "lost" }, `You fall in room ${next.rooms}.`);
    next = fillRoom(next, false);
    next = addLog(next, `Room ${next.rooms}.`);
  }
  return next;
}

/** What follows a fight you survived: the weapon's charge, the bad guy's "fought" ability, then the others watching. */
function aftermath(state: GameState, rc: RoomCard, label: string, used: Weapon | null): GameState {
  let next = state;
  const drop = (s: GameState): GameState => ({ ...s, weapon: null, discard: [...s.discard, s.weapon!.card] });
  if (used?.charged && used.value === 5) next = addLog(adjust(next, -5, isFoe), "Cleave! Other bad guys here do 5 less damage.");
  if (label === "3♠" && next.room.some((x) => isFoe(x) && !isBBEG(x))) next = trigger(adjust(next, 1, isFoe), rc, "Other bad guys here get +1 damage.");
  if (label === "4♣") next = trigger({ ...next, health: Math.min(MAX_HEALTH, next.health + 2) }, rc, "Tasty. You heal 2.");
  if (label === "8♠") next = trigger({ ...next, potionUsed: true }, rc, "Potions won't heal you in this room.");
  if (used && label === "J♠") next = trigger(wear(next, 3), rc, "Your weapon loses 3 more durability.");
  if (used && label === "Q♣" && matchup(WEAPON_TYPES[used.value], rc) !== "weak") next = trigger(drop(next), rc, `Your ${used.label} weapon turns to stone and shatters.`);
  if (used?.charged && used.value === 4 && next.weapon) next = addLog(drop(next), "Your spear is gone.");
  return watchers(next, "fight");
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
  // An unused ability can still be worth something, unless it needs a hit the weapon can't land.
  const foesLeft = [...state.deck, ...state.room.map((rc) => rc.card)].some((c) => c.kind === "joker" || roleOf(c) === "badGuy");
  if (foesLeft && !w.abilityUsed && ![2, 4, 5].includes(w.value)) return state;
  const holy = WEAPON_TYPES[w.value] === "holy";
  const useful = [...state.deck.map((c): RoomCard => ({ card: c })), ...state.room].some((rc) => (holy && rc.card.kind === "joker") || (isFoe(rc) && (canUse(w, rc) || baseValue(rc) < w.lastFought!)));
  if (useful) return state;
  return addLog({ ...state, weapon: null, discard: [...state.discard, w.card] }, `Your ${w.label} weapon is too battered to matter any more. You toss it.`);
}

function addLog(state: GameState, line: string): GameState {
  return { ...state, log: [...state.log, line] };
}
