// The rules engine. Pure functions over a plain state object: no DOM, no Math.random.
// Every action returns a NEW state, so the UI can just re-render whatever comes back.

import { BBEG_VALUE, type Card, type DamageType, type GameState, type PackId, type RoomCard, type Trait, type Weapon, MAX_HEALTH, baseValue, cardLabel, cardsOf, createDeck, durability, effective, hurt, isBBEG, isFoe, isFused, roleOf, roomRole, roomValue, weak } from "./cards";
import { PACKS } from "./packs";
import type { Did, MonsterAbility, WeaponAbility, WeaponKind } from "./packs/types";
import { hashSeed, shuffleSeeded } from "./rng";

export * from "./cards";

const BBEG_TRAIT = weak("holy");

/** Everything its stronghold says about a bad guy. */
function foeOf(rc: RoomCard) {
  const card = effective(rc);
  return card?.kind === "suited" ? (PACKS[card.set ?? "castle"].foes[cardLabel(card)] ?? null) : null;
}

/** Everything its stronghold says about a weapon: damage type and ability. */
export const kindOf = (weapon: Pick<Weapon, "value" | "set">): WeaponKind => PACKS[weapon.set ?? "castle"].weapons[weapon.value];

/** A monster's ability. A mimic has the ability of the card it copied; the BBEG has none. */
export function abilityOf(rc: RoomCard): MonsterAbility | null {
  return foeOf(rc)?.ability ?? null;
}

/** What a bad guy in the room is weak to or resists. A mimic takes after the card it copied. */
export function traitOf(rc: RoomCard): Trait | null {
  return isBBEG(rc) ? BBEG_TRAIT : (foeOf(rc)?.trait ?? null);
}

/** How a weapon of this type fares against a bad guy. */
export function matchup(type: DamageType, rc: RoomCard): Trait["kind"] | null {
  const trait = traitOf(rc);
  return trait?.type === type ? trait.kind : null;
}

/** The weapon's ability, if it's waiting for the next hit. */
const charge = (weapon: Weapon): Partial<WeaponAbility> => (weapon.charged ? kindOf(weapon).ability : {});

/** The weapon's power against this bad guy: half, rounded down, if the bad guy resists it. */
export function powerAgainst(weapon: Weapon, rc: RoomCard): number {
  const { power, unresisted } = charge(weapon);
  const full = power ? power(weapon.value) : weapon.value;
  return !unresisted && matchup(kindOf(weapon).type, rc) === "resists" ? Math.floor(full / 2) : full;
}

/** Can this weapon be used on this bad guy? A worn weapon only works on weaker ones, unless it hits a weakness. */
export function canUse(weapon: Weapon, rc: RoomCard): boolean {
  return !!charge(weapon).hitsAnything || weapon.lastFought === null || roomValue(rc) < weapon.lastFought || matchup(kindOf(weapon).type, rc) === "weak";
}

// ---------------------------------------------------------------- setup

export function newGame(seed: string, pack: PackId = "castle"): GameState {
  const [deck, rng] = shuffleSeeded(createDeck(pack), hashSeed(seed));
  let state: GameState = {
    pack,
    seed,
    rng,
    health: MAX_HEALTH,
    deck,
    room: [],
    weapon: null,
    potionUsed: false,
    silenced: false,
    trapped: false,
    dry: false,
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
  const next = revealJokers({ ...state, deck, room, rooms: state.rooms + 1, interactions: 0, potionUsed: state.dry, dry: false, silenced: false, fledLastRoom });
  return dropUselessWeapon(arrivals(next, kept));
}

// ---------------------------------------------------------------- monster abilities

/** Note that a card's ability went off, in the log and for the screen. */
function trigger(state: GameState, rc: RoomCard, what: string): GameState {
  const a = abilityOf(rc)!;
  return addLog({ ...state, triggers: [...state.triggers, { id: rc.card.id, name: a.name, when: a.when }] }, `${a.name}! ${what}`);
}

/** "Dealt" abilities of the cards that just arrived, once the whole room is on the table. */
function arrivals(state: GameState, kept?: string): GameState {
  let next = state;
  for (const { card } of state.room) {
    const rc = next.room.find((x) => x.card.id === card.id)!;
    const ability = abilityOf(rc);
    if (card.id === kept || ability?.when !== "dealt") continue;
    const result = ability.go?.(next, rc);
    if (result) next = trigger(result[0], rc, result[1]);
  }
  return next;
}

/** "Watching" abilities: the cards still in the room react to what you just did. */
function watchers(state: GameState, did: Did, used: Weapon | null = null): GameState {
  if (state.silenced) return state;
  let next = state;
  for (const { card } of state.room) {
    const rc = next.room.find((x) => x.card.id === card.id)!;
    const ability = abilityOf(rc);
    const result = ability?.when === "watching" && ability.go?.(next, rc, { did, used });
    if (result) next = trigger(result[0], rc, result[1]);
  }
  return next;
}

/** "Last" abilities: this card is about to follow you into the next room. */
function leftForLast(state: GameState): GameState {
  const rc = state.room[0];
  const ability = rc && !state.silenced ? abilityOf(rc) : null;
  const result = ability?.when === "last" && ability.go?.(state, rc);
  return result ? trigger(result[0], rc, result[1]) : state;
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

/** Is there a weapon in hand that may be used on this card? (Otherwise it's bare hands.) */
export function canUseWeapon(state: GameState, rc: RoomCard): boolean {
  return roomRole(rc) === "badGuy" && state.weapon !== null && canUse(state.weapon, rc);
}

// ---------------------------------------------------------------- actions

export function flee(state: GameState): GameState {
  return canFlee(state) ? leave(state, true) : state;
}

/** Set off the "fled" abilities of everyone in the room. They say who follows you out. */
export function partings(state: GameState): { state: GameState; follow: RoomCard[] } {
  let next: GameState = { ...state, triggers: [], trapped: false };
  const follow: RoomCard[] = [];
  for (const rc of state.silenced ? [] : state.room) {
    const ability = abilityOf(rc);
    if (ability?.when !== "fled") continue;
    // A mimic always slips back into the deck, so it can't follow you.
    if (ability.follows && rc.card.kind !== "joker") follow.push(rc);
    const result = ability.follows && rc.card.kind === "joker" ? null : ability.go?.(next, rc);
    if (result) next = trigger(result[0], rc, result[1]);
  }
  return { state: next, follow };
}

/** Leave the room as it stands. `tired` means you can't flee the next one. */
function leave(state: GameState, tired: boolean): GameState {
  // Put the room's cards on the bottom. A joker turns back into a joker and the deck is shuffled,
  // but a fused BBEG stays the BBEG and simply goes to the bottom with the rest.
  const hadJoker = state.room.some((rc) => rc.card.kind === "joker" && !isFused(rc.card));
  const { state: parted, follow } = partings(state);
  let next = parted;
  if (next.health <= 0) return addLog({ ...next, status: "lost" }, `You fall in room ${next.rooms}.`);
  let deck = [...state.deck, ...state.room.filter((rc) => !follow.includes(rc)).map((rc) => rc.card)];
  let rng = state.rng;
  if (hadJoker) [deck, rng] = shuffleSeeded(deck, rng);
  next = addLog({ ...next, deck, rng, room: follow }, hadJoker ? "You flee. The mimic slips back into the deck, which gets shuffled." : "You flee to another room.");
  next = fillRoom(next, tired);
  return addLog(next, `Room ${next.rooms}.${tired ? " Too exhausted to flee again yet." : ""}`);
}

/** The held weapon's ability, if there's a weapon. */
export function weaponAbility(state: GameState): WeaponAbility | null {
  return state.weapon && kindOf(state.weapon).ability;
}

/** Can the held weapon's ability be used right now? (A charged one can be put away again.) */
export function canUseAbility(state: GameState): boolean {
  const w = state.weapon;
  if (!w || w.abilityUsed || state.status !== "playing") return false;
  return kindOf(w).ability.can?.(state) ?? true;
}

/** Use the held weapon's ability. Doesn't count as dealing with a card. */
export function useAbility(state: GameState): GameState {
  if (!canUseAbility(state)) return state;
  const w = state.weapon!;
  const ability = weaponAbility(state)!;
  if (ability.charge) return { ...state, triggers: [], weapon: { ...w, charged: !w.charged } };
  const [next, what] = ability.use!({ ...state, triggers: [], weapon: { ...w, abilityUsed: true } });
  const done = addLog(next, `${ability.name}! ${what}`);
  return ability.flees ? leave(done, false) : done;
}

/** What a fight would do to you, before anything saves you, and why it isn't simply its value. */
export function blow(state: GameState, rc: RoomCard, withWeapon: boolean): { damage: number; twist: { by: number; what: string } | null } {
  const used = withWeapon ? state.weapon : null;
  const quiet = state.silenced || (used && charge(used).hushes);
  const ability = quiet ? null : abilityOf(rc);
  const twist = (ability?.when === "fought" && ability.twist?.(state, rc, used)) || null;
  const raw = Math.max(0, roomValue(rc) + (twist?.by ?? 0) - (used ? powerAgainst(used, rc) : 0));
  return { damage: used && charge(used).halves ? Math.floor(raw / 2) : raw, twist };
}

/**
 * Deal with one card in the room.
 * Bad guy: `withWeapon` uses the weapon in your hand; leave it out to fight bare-handed.
 * Weapon: replaces the one in your hand. Potion: only the first one in each room heals.
 */
export function interact(state: GameState, roomIndex: number, withWeapon = false): GameState {
  const next = resolve(state, roomIndex, withWeapon);
  if (next.status !== "playing" || next === state || next.interactions < interactionsNeeded(state)) return next;
  const dealt = fillRoom(next, false);
  return addLog(dealt, `Room ${dealt.rooms}.`);
}

/** The same, but it stops short of dealing the next room, so it's safe to show as a preview. */
export function resolve(state: GameState, roomIndex: number, withWeapon = false): GameState {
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
    let { damage, twist } = blow(state, rc, withWeapon);
    if (withWeapon) {
      if (!held || !canUseWeapon(state, rc)) return state; // illegal choice: ignore
      // Hitting a weakness with a worn weapon mustn't make it sharper again.
      next.weapon = { ...held, lastFought: charge(held).wearless ? held.lastFought : Math.min(value, held.lastFought ?? value), charged: false, abilityUsed: held.abilityUsed || held.charged };
    }
    const quiet = state.silenced || (withWeapon && charge(held!).hushes);
    const ability = quiet ? null : abilityOf(rc);
    if (twist) next = trigger(next, rc, twist.what);
    if (withWeapon) {
      const type = kindOf(held!).type;
      const how = { weak: ` It is weak to ${type} damage!`, resists: ` It resists ${type} damage, which halves your weapon's power.` };
      const match = charge(held!).unresisted ? null : matchup(type, rc);
      next = addLog(next, `You fight ${name} with your ${held!.label} weapon and take ${damage} damage.${match ? how[match] : ""}`);
    } else next = addLog(next, `You fight ${name} bare-handed and take ${damage} damage.`);
    const saved = ability?.when === "fought" ? ability.save?.(state, damage) : null;
    if (saved) {
      damage = saved[0];
      next = trigger(next, rc, saved[1]);
    }
    next = hurt(next, damage);
    next.discard = [...next.discard, ...cardsOf(rc)];
    if (bbeg && next.health > 0) {
      next.slewBBEG = true;
      next = addLog(next, "The BBEG falls! Your captor is defeated.");
    }
    if (next.health > 0) next = aftermath(next, rc, ability, withWeapon ? held : null);
  } else if (role === "potion") {
    const heal = state.potionUsed ? 0 : Math.min(MAX_HEALTH - state.health, value);
    next.health += heal;
    next.potionUsed = true;
    next.discard = [...next.discard, ...cardsOf(rc)];
    next = addLog(next, state.potionUsed ? `You pour out ${name}. It can't heal you in this room.` : `You drink ${name} and heal ${heal}.`);
    next = watchers(next, state.potionUsed ? "pour" : "drink");
  } else {
    const label = rc.card.kind === "joker" ? `Mimic ${cardLabel(card!)}` : cardLabel(rc.card);
    next.weapon = { card: rc.card, label, value, lastFought: rc.battered ? 10 : null, ...(card!.kind === "suited" && card!.set ? { set: card!.set } : {}) };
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
  }
  return next;
}

/** What follows a fight you survived: the weapon's charge, the bad guy's "fought" ability, then the others watching. */
function aftermath(state: GameState, rc: RoomCard, ability: MonsterAbility | null, used: Weapon | null): GameState {
  let next = state;
  const spent = used ? charge(used) : {};
  const hit = spent.hit?.(next, rc, used!);
  if (hit) next = addLog(hit[0], hit[1]);
  const result = ability?.when === "fought" && ability.go?.(next, rc, { did: "fight", used });
  if (result) next = trigger(result[0], rc, result[1]);
  const end = next.weapon && spent.after?.(next, rc, used!);
  if (end) next = addLog(end[0], end[1]);
  return watchers(next, "fight", used);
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
  const { ability, type } = kindOf(w);
  if (foesLeft && !w.abilityUsed && (!ability.charge || ability.hitsAnything)) return state;
  const holy = type === "holy";
  const useful = [...state.deck.map((c): RoomCard => ({ card: c })), ...state.room].some((rc) => (holy && rc.card.kind === "joker") || (isFoe(rc) && (canUse(w, rc) || baseValue(rc) < w.lastFought!)));
  if (useful) return state;
  return addLog({ ...state, weapon: null, discard: [...state.discard, w.card] }, `Your ${w.label} weapon is too battered to matter any more. You toss it.`);
}

function addLog(state: GameState, line: string): GameState {
  return { ...state, log: [...state.log, line] };
}
