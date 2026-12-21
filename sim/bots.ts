// Bots that play Stronghold Escape through the real rules engine.
// They only use what a human could see: the room, their weapons, health, and which cards
// have already gone by (card counting). None of them peek at the deck order.

import {
  type GameState,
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
// Grab weapons, drink potions when hurt, fight the smallest bad guy with the strongest usable
// weapon, and flee rooms that look deadly.

export const greedyBot: Bot = (state) => {
  if (canFlee(state) && roomDanger(state) >= state.health) return flee(state);
  const room = state.room.map((rc, i) => ({ i, role: roomRole(rc), v: roomValue(rc) }));
  const weapon = room.find((c) => c.role === "weapon");
  if (weapon) return interact(state, weapon.i);
  const potion = room.filter((c) => c.role === "potion").sort((a, b) => b.v - a.v)[0];
  if (potion && state.health < 20) return interact(state, potion.i);
  const bad = room.filter((c) => c.role === "badGuy").sort((a, b) => a.v - b.v)[0];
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

/** How good a position is. Weapons are worth more fresh than worn; a death is terrible. */
function score(s: GameState): number {
  if (s.status === "lost") return -1000 + s.rooms;
  if (s.status === "won") return 1000 + s.health;
  let weaponWorth = 0;
  for (const w of s.weapons) {
    const reach = w.lastFought === null ? 1 : Math.min(1, (w.lastFought - 2) / 12);
    weaponWorth += w.value * reach * 0.6;
  }
  return s.health + weaponWorth;
}

/** Best sequence of moves to finish the current room (search ends when the room changes). */
function bestLine(state: GameState): { line: Move[]; result: GameState } {
  let best: { line: Move[]; result: GameState } = { line: [], result: state };
  let bestScore = -Infinity;
  const room = state.rooms;
  const dfs = (s: GameState, line: Move[]) => {
    if (s.status !== "playing" || s.rooms !== room) {
      const sc = score(s);
      if (sc > bestScore) [bestScore, best] = [sc, { line, result: s }];
      return;
    }
    for (const m of moves(s)) dfs(play(s, m), [...line, m]);
  };
  dfs(state, []);
  return best;
}

export function makePlannerBot(fleeThreshold: number): Bot {
  let plan: Move[] = [];
  let planRoom = -1;
  let planSeed = "";
  return (state) => {
    if (state.rooms !== planRoom || state.seed !== planSeed || plan.length === 0) {
      const { line, result } = bestLine(state);
      const loss = state.health - (result.status === "lost" ? 0 : result.health);
      if (canFlee(state) && (result.status === "lost" || loss >= fleeThreshold)) return flee(state);
      plan = line;
      planRoom = state.rooms;
      planSeed = state.seed;
    }
    return play(state, plan.shift()!);
  };
}
