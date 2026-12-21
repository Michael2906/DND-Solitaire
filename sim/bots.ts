// Bots that play DND Solitaire through the real rules engine.
// They only use what a human could see: the room, their weapons, health, and which cards
// have already gone by (card counting). None of them peek at the deck order.

import { shuffleSeeded } from "../src/rng";
import {
  type GameState,
  revealJokers,
  type RoomCard,
  canFlee,
  canUse,
  flee,
  interact,
  roomRole,
  roomValue,
} from "../src/game";

export type Bot = (state: GameState, random: () => number) => GameState;

/** One move = interact with a room card (optionally with a weapon). */
interface Move {
  roomIndex: number;
  weaponIndex?: number;
}

/** Legal moves. Weapon choices are trimmed to distinct (value, wear) pairs to keep search small. */
function moves(state: GameState): Move[] {
  const out: Move[] = [];
  state.room.forEach((rc, i) => {
    if (roomRole(rc) !== "badGuy") return out.push({ roomIndex: i });
    out.push({ roomIndex: i }); // bare hands
    const seen = new Set<string>();
    state.weapons.forEach((w, wi) => {
      const key = `${w.value}/${w.lastFought}`;
      if (canUse(w, roomValue(rc)) && !seen.has(key)) {
        seen.add(key);
        out.push({ roomIndex: i, weaponIndex: wi });
      }
    });
  });
  return out;
}

const play = (s: GameState, m: Move) => interact(s, m.roomIndex, m.weaponIndex);

// ------------------------------------------------------------------ 1. Random: no strategy at all.

export const randomBot: Bot = (state, random) => {
  const ms = moves(state);
  return play(state, ms[Math.floor(random() * ms.length)]);
};

// ------------------------------------------------------------------ 2. Greedy: sensible habits, no lookahead.
// Grab weapons, drink potions when hurt, fight the BIGGEST bad guy first with the strongest
// usable weapon (so weapons wear down from the top), and flee rooms that look deadly.

export const greedyBot: Bot = (state) => {
  if (canFlee(state) && roomDanger(state) >= state.health) return flee(state);
  const room = state.room.map((rc, i) => ({ i, role: roomRole(rc), v: roomValue(rc) }));
  const weapon = room.find((c) => c.role === "weapon");
  if (weapon) return interact(state, weapon.i);
  const potion = room.filter((c) => c.role === "potion").sort((a, b) => b.v - a.v)[0];
  if (potion && state.health < 20) return interact(state, potion.i);
  const bad = room.filter((c) => c.role === "badGuy").sort((a, b) => b.v - a.v)[0];
  if (bad) {
    const usable = state.weapons.map((w, wi) => ({ w, wi })).filter(({ w }) => canUse(w, bad.v));
    usable.sort((a, b) => b.w.value - a.w.value);
    return interact(state, bad.i, usable[0]?.wi);
  }
  return interact(state, room[0].i); // only a potion at full health left
};

/** Rough damage you'd take dealing with the 3 easiest cards bare-handed, minus potions. */
function roomDanger(state: GameState): number {
  const costs = state.room.map((rc) => {
    const v = roomValue(rc);
    const role = roomRole(rc);
    if (role !== "badGuy") return role === "potion" ? -v : 0;
    const best = Math.max(0, ...state.weapons.filter((w) => canUse(w, v)).map((w) => w.value));
    return Math.max(0, v - best);
  });
  costs.sort((a, b) => a - b);
  return costs.slice(0, 3).reduce((a, b) => a + b, 0);
}

// ------------------------------------------------------------------ 3. Planner: a strong player.
// At the start of each room it tries every order of every card and weapon choice for the
// whole room, keeps the best line, and flees if even the best line costs too much.

/** Knobs for the strategist's judgement. Tuned by simulation (see sim/tune.ts). */
export interface Judgement {
  /** How much healing still in the deck counts, vs health now. */
  potionWeight: number;
  /**
   * How much a potion ON THE TABLE (e.g. carried into the next room) counts. You pick the
   * moment to drink it, so it is at least as good as health: 16 health + an 8♥ in hand beats
   * 20 health with nothing.
   */
  heldPotionWeight: number;
  /** How much damage still to come counts (after the best use of weapons). */
  damageWeight: number;
  /**
   * How much a weapon still in the deck counts toward future fights. You don't know when it
   * will turn up, so it can't be relied on like one in hand.
   */
  futureWeaponWeight: number;
  /** Below this health you're one bad room from death... */
  dangerLine: number;
  /** ...and each point under it costs this much extra (grows with the square). */
  dangerWeight: number;
}

export const DEFAULT_JUDGEMENT: Judgement = {
  potionWeight: 1,
  heldPotionWeight: 1.15,
  damageWeight: 1,
  futureWeaponWeight: 0.8,
  dangerLine: 10,
  dangerWeight: 1,
};

/**
 * How good a position is, the way a strong player sizes it up. Every card must eventually be
 * dealt with, so your real standing is:
 *
 *     health  +  healing still to come  -  damage still to come (after the best use of weapons)
 *     - a danger penalty when health is low (one bad room away from death).
 *
 * This is what makes the habits fall out of the search:
 *  - Drinking a potion at high health throws the overflow away: health is capped but the potion
 *    leaves the "still to come" pile at full value. So it fights first and drinks after, and
 *    carries a potion forward rather than wasting it.
 *  - Pushing a monster into the next room isn't free: it's still in the damage pile.
 *  - Weapons are valued by card counting: walk through every bad guy still to come (biggest
 *    first), give each the weapon that saves the most against it (weapons still in the deck
 *    count too), and let that weapon wear down as it would. Wearing a big fresh weapon on a 2
 *    costs all the kings it could have hit, so it uses the small weapon on small fry.
 *  - A mimic copying a monster is phantom damage: leaving it as the leftover shuffles it away
 *    unfought, which removes it from the damage pile. A mimic copying a potion or weapon is a
 *    free extra card, so it takes it.
 */
function judge(j: Judgement) {
  /**
   * `start` is the position at the start of the room. The card carried into the next room is
   * the one that was already in this room; the rest of the new room is treated as unknown
   * (it came off the deck), so the bot never uses cards a player couldn't see yet.
   */
  return (s: GameState, start: GameState): number => {
    if (s.status === "lost") return -1000 + s.rooms;
    if (s.status === "won") return 1000 + s.health;
    const startIds = new Set(start.room.map((rc) => rc.card.id));
    const carried = s.room.filter((rc) => startIds.has(rc.card.id));
    // Unknown future: the deck plus the freshly dealt cards, all as plain (unrevealed) cards.
    const unknown: RoomCard[] = [...s.deck, ...s.room.filter((rc) => !startIds.has(rc.card.id)).map((rc) => rc.card)].map((card) => ({ card }));

    const potionSum = (rcs: RoomCard[]) => rcs.filter((rc) => roomRole(rc) === "potion").reduce((sum, rc) => sum + roomValue(rc), 0);
    const healing = j.potionWeight * potionSum(unknown) + j.heldPotionWeight * potionSum(carried);

    // Weapons: in hand (or carried on the table) count fully; ones still in the deck are discounted.
    type Reach = { value: number; last: number | null; factor: number };
    const inHand: Reach[] = [
      ...s.weapons.map((w) => ({ value: w.value, last: w.lastFought, factor: 1 })),
      ...carried.filter((rc) => roomRole(rc) === "weapon").map((rc) => ({ value: roomValue(rc), last: null, factor: 1 })),
    ];
    const future: Reach[] = unknown.filter((rc) => roomRole(rc) === "weapon").map((rc) => ({ value: roomValue(rc), last: null, factor: j.futureWeaponWeight }));
    let damage = 0;
    const fight = (v: number, pool: Reach[]) => {
      let best: Reach | null = null;
      const save = (w: Reach) => Math.min(v, w.value) * w.factor;
      for (const w of pool) if ((w.last === null || v < w.last) && (!best || save(w) > save(best))) best = w;
      if (best) {
        damage += v - save(best);
        best.last = v;
      } else damage += v;
    };
    // The carried monster is faced next room, with what you hold now...
    for (const v of carried.filter((rc) => roomRole(rc) === "badGuy").map(roomValue).sort((a, b) => b - a)) fight(v, inHand);
    // ...the rest later, biggest first, with whatever weapon saves the most.
    const all = [...inHand, ...future];
    for (const v of unknown.filter((rc) => roomRole(rc) === "badGuy").map(roomValue).sort((a, b) => b - a)) fight(v, all);

    const danger = Math.max(0, j.dangerLine - s.health);
    return s.health + healing - j.damageWeight * damage - (j.dangerWeight * danger * danger) / j.dangerLine;
  };
}

/** The original (too-protective) weapon scoring, kept for comparison. */
function oldScore(s: GameState): number {
  if (s.status === "lost") return -1000 + s.rooms;
  if (s.status === "won") return 1000 + s.health;
  let weaponWorth = 0;
  for (const w of s.weapons) {
    const reach = w.lastFought === null ? 1 : Math.min(1, (w.lastFought - 2) / 12);
    weaponWorth += w.value * reach * 0.6;
  }
  return s.health + weaponWorth;
}

/** Every way to finish the current room: each line of moves with its end position and score. */
function allLines(state: GameState, score: Score): { line: Move[]; result: GameState; score: number }[] {
  const out: { line: Move[]; result: GameState; score: number }[] = [];
  const room = state.rooms;
  const dfs = (s: GameState, line: Move[]) => {
    if (s.status !== "playing" || s.rooms !== room) return void out.push({ line, result: s, score: score(s, state) });
    for (const m of moves(s)) dfs(play(s, m), [...line, m]);
  };
  dfs(state, []);
  return out;
}

/** Best sequence of moves to finish the current room (search ends when the room changes). */
type Score = (s: GameState, start: GameState) => number;

function bestLine(state: GameState, score: Score): { line: Move[]; result: GameState } {
  let best: { line: Move[]; result: GameState } = { line: [], result: state };
  let bestScore = -Infinity;
  const room = state.rooms;
  const dfs = (s: GameState, line: Move[]) => {
    if (s.status !== "playing" || s.rooms !== room) {
      const sc = score(s, state);
      if (sc > bestScore) [bestScore, best] = [sc, { line, result: s }];
      return;
    }
    for (const m of moves(s)) dfs(play(s, m), [...line, m]);
  };
  dfs(state, []);
  return best;
}

/**
 * A strong player. Each room it searches every order and weapon choice for the whole room
 * and plays the best line. It flees when even that line would kill it (Michael's rule:
 * clear the room even down to 1 health, flee only when there's no way out alive), or,
 * for comparison runs, when the best line costs `fleeThreshold` or more health.
 * Use fleeThreshold = 99 for Michael's rule.
 * judgement: see Judgement and judge(); "old" = the original, weapon-hoarding scoring.
 */
export function makePlannerBot(fleeThreshold: number, judgement: Judgement | "old" = DEFAULT_JUDGEMENT): Bot {
  const score = judgement === "old" ? oldScore : judge(judgement);
  let plan: Move[] = [];
  let planRoom = -1;
  let planSeed = "";
  return (state) => {
    if (state.rooms !== planRoom || state.seed !== planSeed || plan.length === 0) {
      const { line, result } = bestLine(state, score);
      const loss = state.health - (result.status === "lost" ? 0 : result.health);
      if (canFlee(state) && (result.status === "lost" || loss >= fleeThreshold)) return flee(state);
      plan = line;
      planRoom = state.rooms;
      planSeed = state.seed;
    }
    return play(state, plan.shift()!);
  };
}

/**
 * The strategist plus one more room of foresight. For its `candidates` best lines through this
 * room it imagines `samples` possible next rooms (the cards still unseen, shuffled: it never
 * peeks at the real order), plays each imagined room as well as it can, and picks the line
 * that holds up best on average. Same flee rule as makePlannerBot.
 */
export function makeDeepBot(fleeThreshold: number, candidates = 4, samples = 6, judgement: Judgement = DEFAULT_JUDGEMENT): Bot {
  const score = judge(judgement);
  let plan: Move[] = [];
  let planRoom = -1;
  let planSeed = "";
  return (state, random) => {
    if (state.rooms !== planRoom || state.seed !== planSeed || plan.length === 0) {
      const lines = allLines(state, score).sort((a, b) => b.score - a.score);
      const top = lines[0];
      const loss = state.health - (top.result.status === "lost" ? 0 : top.result.health);
      if (canFlee(state) && (top.result.status === "lost" || loss >= fleeThreshold)) return flee(state);

      // Distinct end positions only (many orders end in the same place).
      const seen = new Set<string>();
      const shortlist = lines.filter((l) => {
        const key = `${l.result.health}|${l.result.weapons.map((w) => w.value + "/" + w.lastFought).join(",")}|${l.result.room.map((rc) => rc.card.id).filter((id) => state.room.some((rc) => rc.card.id === id)).join(",")}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, candidates);

      let best = top;
      let bestValue = -Infinity;
      for (const cand of shortlist) {
        const r = cand.result;
        if (r.status !== "playing") {
          const v = cand.score;
          if (v > bestValue) [bestValue, best] = [v, cand];
          continue;
        }
        const startIds = new Set(state.room.map((rc) => rc.card.id));
        const carried = r.room.filter((rc) => startIds.has(rc.card.id));
        const unseen = [...r.deck, ...r.room.filter((rc) => !startIds.has(rc.card.id)).map((rc) => rc.card)];
        let total = 0;
        for (let i = 0; i < samples; i++) {
          const [deck] = shuffleSeeded(unseen, Math.floor(random() * 2 ** 32));
          const need = 4 - carried.length;
          let imagined: GameState = { ...r, room: [...carried, ...deck.slice(0, need).map((card) => ({ card }))], deck: deck.slice(need), interactions: 0, fledLastRoom: false };
          imagined = revealJokers(imagined);
          const next = bestLine(imagined, score);
          // If the imagined room is certain death you'd flee it: count that as a bad (not fatal) outcome.
          total += next.result.status === "lost" ? cand.score - 10 : score(next.result, imagined);
        }
        const v = total / samples;
        if (v > bestValue) [bestValue, best] = [v, cand];
      }
      plan = best.line;
      planRoom = state.rooms;
      planSeed = state.seed;
    }
    return play(state, plan.shift()!);
  };
}
