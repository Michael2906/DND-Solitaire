// Bots that play Stronghold through the real rules engine.
// They only use what a human could see: the room, their weapons, health, and which cards
// have already gone by (card counting). None of them peek at the deck order.

import {
  type GameState,
  type RoomCard,
  canFlee,
  canUseAbility,
  canUseWeapon,
  flee,
  interact,
  isBBEG,
  isFused,
  powerAgainst,
  roomRole,
  roomValue,
  traitOf,
  useAbility,
} from "../src/game";
import { PACKS } from "../src/packs";

export type Bot = (state: GameState, random: () => number) => GameState;

/** One move = interact with a room card (a bad guy with your weapon, or bare-handed). */
interface Move {
  roomIndex: number;
  withWeapon?: boolean;
  /** Use the weapon's ability instead (roomIndex is ignored). */
  ability?: boolean;
}

function moves(state: GameState): Move[] {
  return state.room.flatMap((rc, i): Move[] => (canUseWeapon(state, rc) ? [{ roomIndex: i }, { roomIndex: i, withWeapon: true }] : [{ roomIndex: i }]));
}

const play = (s: GameState, m: Move) => (m.ability ? useAbility(s) : interact(s, m.roomIndex, m.withWeapon));

// ------------------------------------------------------------------ 1. Random: no strategy at all.

export const randomBot: Bot = (state, random) => {
  const ms = moves(state);
  return play(state, ms[Math.floor(random() * ms.length)]);
};

// ------------------------------------------------------------------ 2. Greedy: sensible habits, no lookahead.
// Grab weapons, drink a potion when hurt, fight the BIGGEST bad guy first with the weapon
// (so it wears down from the top), and flee rooms that look deadly.

export const greedyBot: Bot = (state) => {
  if (canFlee(state) && roomDanger(state) >= state.health) return flee(state);
  const room = state.room.map((rc, i) => ({ i, role: roomRole(rc), v: roomValue(rc) }));
  const weapon = room.find((c) => c.role === "weapon");
  if (weapon) return interact(state, weapon.i);
  const potion = room.filter((c) => c.role === "potion").sort((a, b) => b.v - a.v)[0];
  if (potion && state.health < 20 && !state.potionUsed) return interact(state, potion.i);
  const bad = room.filter((c) => c.role === "badGuy").sort((a, b) => b.v - a.v)[0];
  if (bad) {
    return interact(state, bad.i, canUseWeapon(state, state.room[bad.i]));
  }
  return interact(state, room[0].i); // only a potion at full health left
};

/** Rough damage you'd take dealing with the 3 easiest cards bare-handed, minus potions. */
function roomDanger(state: GameState): number {
  const costs = state.room.map((rc) => {
    const v = roomValue(rc);
    const role = roomRole(rc);
    if (role !== "badGuy") return role === "potion" ? -v : 0;
    return Math.max(0, v - (canUseWeapon(state, rc) ? powerAgainst(state.weapon!, rc) : 0));
  });
  costs.sort((a, b) => a - b);
  return costs.slice(0, 3).reduce((a, b) => a + b, 0);
}

// ------------------------------------------------------------------ 3. Strategist: thinks the whole run through.
// It tries every way to play the current room (order, weapon or bare hands, which card to leave).
// For each, it plays out the rest of the run many times with the unseen cards shuffled (card
// counting, never peeking) and keeps the line that escapes most often.

/** Every distinct position you can reach by finishing the current room. */
function finishes(state: GameState): { line: Move[]; result: GameState }[] {
  const out = new Map<string, { line: Move[]; result: GameState }>();
  const seen = new Set<string>();
  const here = new Set(state.room.map((rc) => rc.card.id));
  const key = (s: GameState) => `${s.status}|${s.health}|${s.weapon?.card.id}/${s.weapon?.lastFought}/${s.weapon?.abilityUsed}/${s.weapon?.charged}|${s.silenced}|${s.trapped}|${s.potionUsed && s.rooms === state.rooms}|${s.slewBBEG}|${s.room.filter((rc) => here.has(rc.card.id)).map((rc) => rc.card.id + roomValue(rc))}`;
  const dfs = (s: GameState, line: Move[]) => {
    const k = key(s) + (s.rooms === state.rooms);
    if (seen.has(k)) return;
    seen.add(k);
    if (s.status !== "playing" || s.rooms !== state.rooms) return void out.set(k, { line, result: s });
    const ability: Move[] = canUseAbility(s) && !s.weapon!.charged ? [{ roomIndex: -1, ability: true }] : [];
    for (const m of [...ability, ...moves(s)]) dfs(play(s, m), [...line, m]);
  };
  dfs(state, []);
  return [...out.values()];
}

// Quick playouts use bare numbers: 2..15 = bad guy, 102..110 = weapon, 202..210 = potion, 0 = joker.
// A bad guy also carries its trait: + 1000 x the type it is weak to, or + 10000 x the type it resists.
const TYPES = ["", "slashing", "piercing", "bludgeoning", "holy"];
let TYPE_OF: number[] = []; // damage type by power, for the stronghold being played
const learn = (state: GameState) => (TYPE_OF = Array.from({ length: 11 }, (_, power) => TYPES.indexOf(PACKS[state.pack].weapons[power]?.type ?? "")));
const BOSS = 4015;
const traitCode = (rc: RoomCard): number => {
  const t = traitOf(rc);
  return t ? TYPES.indexOf(t.type) * (t.kind === "weak" ? 1000 : 10000) : 0;
};
const quick = (rc: RoomCard): number => {
  const role = roomRole(rc);
  return role === "badGuy" ? roomValue(rc) + traitCode(rc) : role === "weapon" ? 100 + roomValue(rc) : role === "potion" ? 200 + roomValue(rc) : 0;
};

/** What a weapon is worth holding: its power, less as it wears down. */
const grip = (power: number, last: number) => power * Math.min(1, (last - 2) / 12);

/** Play the rest of a run with sensible habits. Returns 1 for an escape, or a sliver for how far it got. */
function playout(hp: number, power: number, last: number, carried: number[], deck: number[]): number {
  const total = deck.length + carried.length;
  let room = [...carried];
  let at = 0;
  for (;;) {
    while (room.length < 4 && at < deck.length) room.push(deck[at++]);
    if (!room.length) return 1;
    const final = at >= deck.length;
    // A joker copies the next card; with nothing left it is the BBEG.
    const cards = room.map((c) => (c === 0 ? (deck.slice(at, at + 3).find((n) => n !== 0) ?? BOSS) : c));
    let best = -Infinity;
    let pick = { hp: 0, power: 0, last: 0, leave: -1 };
    for (let leave = final ? -1 : 0; leave < (final ? 0 : room.length); leave++) {
      let h = hp;
      let p = power;
      let l = last;
      const foes: number[] = [];
      let potion = 0;
      let blade = 0;
      cards.forEach((c, i) => {
        if (i === leave) return;
        if (c > 200 && c < 300) potion = Math.max(potion, c - 200);
        else if (c > 100 && c < 200) blade = Math.max(blade, c - 100);
        else foes.push(c);
      });
      foes.sort((a, b) => (b % 1000) - (a % 1000));
      // A new weapon must be picked up: use the old one first, unless the new one is better.
      const swapFirst = blade > 0 && grip(blade, 15) >= grip(p, l);
      if (swapFirst) [p, l] = [blade, 16];
      let drunk = false;
      for (const foe of foes) {
        const f = foe % 1000;
        const isWeak = p > 0 && Math.floor(foe / 1000) % 10 === TYPE_OF[p];
        const power = p > 0 && Math.floor(foe / 10000) === TYPE_OF[p] ? Math.floor(p / 2) : p;
        const armed = p > 0 && (f < l || isWeak);
        // Don't dull a good weapon on small fry unless health is short or it's about to be replaced.
        const use = armed && (f >= l || f >= 6 || f >= l - 4 || h <= f + 6 || (blade > 0 && !swapFirst));
        const hurt = use ? Math.max(0, f - power) : f;
        if (!drunk && potion && (hurt >= h || h + potion <= 20)) [h, drunk] = [Math.min(20, h + potion), true];
        h -= hurt;
        if (h <= 0) break;
        if (use) l = Math.min(l, f);
      }
      if (h > 0 && potion && !drunk) h = Math.min(20, h + potion);
      if (blade && !swapFirst) [p, l] = [blade, 16];
      const stay = leave < 0 || room[leave] === 0 ? 0 : cards[leave];
      const left = stay > 1000 || stay < 100 ? -(stay % 1000) * 0.6 : stay > 200 ? (stay - 200) * 0.7 : (stay - 100) * 0.4;
      const v = h <= 0 ? -100 + h : h + grip(p, l) * 0.9 + left;
      if (v > best) [best, pick] = [v, { hp: h, power: p, last: l, leave }];
    }
    if (pick.hp <= 0) return ((at - room.length) / Math.max(1, total)) * 0.02;
    if (final) return 1;
    ({ hp, power, last } = pick);
    const kept = room[pick.leave];
    room = kept === 0 ? [] : [kept];
    if (kept === 0) deck.splice(at + Math.floor(Math.random() * (deck.length - at + 1)), 0, 0);
  }
}

/** Shuffle in place (Fisher-Yates). */
function mix(cards: number[], random: () => number): number[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [cards[i], cards[k]] = [cards[k], cards[i]];
  }
  return cards;
}

/**
 * `flees`: "doomed" = Michael's rule, flee only when no line survives the room.
 * "whenever" = also flee whenever the playouts say it helps.
 */
export function makeStrategist(samples = 60, flees: "doomed" | "whenever" = "doomed"): Bot {
  let plan: Move[] = [];
  let planRoom = -1;
  let planSeed = "";
  return (state, random) => {
    if (state.rooms !== planRoom || state.seed !== planSeed || plan.length === 0) {
      learn(state);
      const here = new Set(state.room.map((rc) => rc.card.id));
      const value = (s: GameState): number => {
        if (s.status === "lost") return -1;
        if (s.status === "won") return 2;
        const carried = s.room.filter((rc) => here.has(rc.card.id) && !(rc.card.kind === "joker" && !isBBEG(rc))).map(quick);
        const unseen = [...s.deck, ...s.room.filter((rc) => !here.has(rc.card.id)).map((rc) => rc.card)].map((card) => (isFused(card) ? BOSS : quick({ card })));
        let sum = 0;
        for (let i = 0; i < samples; i++) sum += playout(s.health, s.weapon?.value ?? 0, s.weapon?.lastFought ?? 16, carried, mix([...unseen], random));
        // A small nudge to keep an ability for later when using it now makes no difference.
        return sum / samples + (s.weapon && !s.weapon.abilityUsed ? 0.005 : 0);
      };
      const lines = finishes(state).map((f) => ({ ...f, value: value(f.result) }));
      const best = lines.reduce((a, b) => (b.value > a.value ? b : a));
      if (canFlee(state)) {
        if (best.result.status === "lost") return flee(state);
        if (flees === "whenever") {
          const bottom = state.room.map((rc) => (rc.card.kind === "joker" && !isFused(rc.card) ? 0 : quick(rc)));
          let sum = 0;
          for (let i = 0; i < samples; i++) sum += playout(state.health, state.weapon?.value ?? 0, state.weapon?.lastFought ?? 16, [], [...mix(state.deck.map((card) => (isFused(card) ? BOSS : quick({ card }))), random), ...bottom]);
          if (sum / samples > best.value) return flee(state);
        }
      }
      plan = best.line;
      planRoom = state.rooms;
      planSeed = state.seed;
    }
    return play(state, plan.shift()!);
  };
}
