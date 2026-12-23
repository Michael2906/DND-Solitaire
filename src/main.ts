import "@fontsource-variable/grenze-gotisch";
import "@fontsource/grenze/400.css";
import "@fontsource/grenze/600.css";
import "@fontsource/grenze/700.css";
import * as art from "./art";
import { claim, collapse, drink, FALL, standUp, strike } from "./attacks";
import * as fx from "./fx";
import { BBEG_VALUE, type GameState, type PackId, type Rank, type RoomCard, type Trigger, abilityOf, baseValue, blow, canFlee, canUseAbility, canUseWeapon, cardLabel, durability, effective, flee, interact, interactionsNeeded, isBBEG, isFused, kindOf, matchup, MAX_HEALTH, newGame, partings, powerAgainst, resolve, roomRole, roomValue, traitOf, useAbility, weaponAbility } from "./game";
import { isPack, PACKS } from "./packs";
import { randomSeed } from "./rng";
import { buildScene, setDepth, walk } from "./scene";
import { compareRuns, isSlayer, loadRuns, saveRun } from "./scores";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const DECK_START = 42; // cards left once the first room is dealt

// The seed lives in the URL (?seed=...) so friends can race the exact same stronghold.
// `?in=` says which stronghold; without it, it's the original castle.
const link = new URLSearchParams(location.search);
const linkedPack = link.get("in");
let state: GameState = newGame(link.get("seed") || randomSeed(), isPack(linkedPack) ? linkedPack : "castle");
let slots: (string | null)[] = []; // which card id sits in each place on the table
let open: string | null = null; // the card you've picked up to look at, or "hand" for the weapon you hold
let openedAt = 0;
let recorded = false;
let started = false;
let lockedUntil = 0;

// ---------------------------------------------------------------- page shell (built once)

fx.applyEffects();
buildScene();
$("#app").innerHTML = `
  <header class="top">
    <h1>Stronghold</h1>
    <dl class="stats">
      <div><dt>Room</dt><dd id="rooms"></dd></div>
      <div><dt>Deck</dt><dd id="deckcount"></dd></div>
    </dl>
    <nav>
      <button class="link" data-act="rules">Rules</button>
      <button class="link" data-act="log">Log</button>
      <button class="link" data-act="effects" id="effects"></button>
      <button class="link" data-act="new">New game</button>
    </nav>
  </header>
  <section class="hp" id="hp" aria-label="Health">
    <div class="hp-die">${art.d20()}<b id="hpnum"></b></div>
    <div class="hp-tube"><div class="hp-ghost"></div><div class="hp-fill"><i></i></div><div class="hp-preview"></div><div class="hp-ticks"></div><span id="hptext"></span></div>
  </section>
  <main class="table">
    <div class="prompt"><div class="candles" id="candles" aria-hidden="true"></div><p id="prompt"></p></div>
    <div class="cards" id="cards">${[0, 1, 2, 3].map((i) => `<div class="slot" data-slot="${i}"></div>`).join("")}</div>
    <div class="actions">
      <button id="flee" class="flee" data-act="flee"><span>Flee</span></button>
      <section class="hand" id="hand" aria-label="In your hand"></section>
      <p class="flask" id="flask"></p>
      <div class="pile" id="pile" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
    <p id="ticker" aria-live="polite"></p>
  </main>
  <div class="orbs" id="orbs" hidden></div>
  <section class="peek" id="peek" aria-live="polite" hidden></section>
  <div class="banner" id="banner" aria-hidden="true"></div>

  <div class="title" id="title">
    <div class="gate left"></div><div class="gate right"></div>
    <div class="title-in">
      <div class="d20-stage" aria-hidden="true"><div class="d20-solid">${art.d20Solid(118)}</div></div>
      <p class="logo" aria-hidden="true">${[..."Stronghold"].map((ch, i) => `<span data-ch="${ch}" style="--i:${i}">${ch}</span>`).join("")}</p>
      <p class="pitch" id="pitch"></p>
      <div class="packs" role="group" aria-label="Which stronghold?">${packTiles()}</div>
      <button class="molten" data-act="enter"><span>Escape the stronghold</span></button>
      <p class="sub"><button class="link" data-act="rules">How to play</button><span>Seed <b id="titleseed"></b></span></p>
    </div>
  </div>

  <dialog id="rules" class="sheet"><h2>How to play</h2>
    <p>Clear every card from the deck to escape. You start with 20 health and can never have more.</p>
    <ul class="kinds" id="kinds"></ul>
    <p>Pick a card to see what it will do. Nothing happens until you press one of the circles on it. Click anywhere else to let go.</p>
    <p>Every bad guy has an <b>ability</b> that goes off when something happens, like being dealt with a potion or left for last. Every weapon has an ability you can use once. The ones that change a hit are a purple circle on the bad guy's card. For the rest, pick the weapon in your hand.</p>
    <p>Each room has 4 cards. Deal with 3 and the last one follows you into the next room. In the final room you must clear them all.</p>
    <p>You can flee a room before touching any card, which puts it on the bottom of the deck. You can't flee twice in a row.</p>
    <p class="keys">Keys: <kbd>1</kbd>–<kbd>4</kbd> look at a card, <kbd>W</kbd> your weapon, <kbd>F</kbd> flee, <kbd>Esc</kbd> let go of a card.</p>
    <form method="dialog"><button class="molten"><span>Got it</span></button></form></dialog>
  <dialog id="packs" class="sheet"><h2>Which stronghold?</h2><div class="packs">${packTiles()}</div><form method="dialog"><button class="plain">Never mind</button></form></dialog>
  <dialog id="log" class="sheet"><h2>The story so far</h2><ol id="loglist"></ol><form method="dialog"><button class="molten"><span>Back to it</span></button></form></dialog>
  <dialog id="end" class="end"></dialog>`;

/** A button for each stronghold, with a few of its locals. */
function packTiles(): string {
  return Object.values(PACKS).map((p) => `<button class="pack" data-pack="${p.id}"><span class="faces">${art.monster("♠", "7", p.id)}${art.bbeg(p.id)}${art.monster("♣", "K", p.id)}</span><b>${p.name}</b><small>${p.blurb}</small></button>`).join("");
}

/** Make everything on the page look like this stronghold. */
function decorate(pack: PackId): void {
  art.dress(pack);
  document.documentElement.dataset.pack = pack;
  $("#pitch").textContent = PACKS[pack].pitch;
  document.querySelectorAll<HTMLElement>("#title .pack").forEach((el) => el.setAttribute("aria-pressed", String(el.dataset.pack === pack)));
  $("#kinds").innerHTML = `
      <li>${art.monster("♠", "9")}<div><b>Bad guys</b> are black cards. Fight bare-handed and take their full value (J 11, Q 12, K 13, A 14), or use a weapon to take that much less.</div></li>
      <li>${art.weapon(9)}<div><b>Weapons</b> are diamonds. You can carry one, so a new one replaces it. Durability is the strongest bad guy it can still fight: 15 when new, then one less than the last one it hit. You can always choose bare hands instead.</div></li>
      <li class="types">${(["slashing", "piercing", "bludgeoning", "holy"] as const).map((t) => art.typeIcon(t)).join("")}<div><b>Damage types</b> are slashing, piercing, bludgeoning and holy. If a bad guy is <b class="weak">weak</b> to your weapon, you can hit it however worn the weapon is. If it <b class="resists">resists</b> your weapon, durability still counts and the weapon has half its power, rounded down.</div></li>
      <li>${art.potion(8)}<div><b>Potions</b> are hearts. They heal their value, up to 20. Only the first one you use in each room heals you.</div></li>
      <li>${art.chest()}<div><b>Mimics</b> are jokers. They copy the next card in the deck, so they show you what's coming. Leave one for last and it shuffles away.</div></li>
      <li>${art.bbeg()}<div><b>The BBEG</b> is a mimic with nothing left to copy, or two mimics in one room. Worth 15, and weak only to holy damage. Beat it and escape to top the scoreboard.</div></li>
    `;
}
decorate(state.pack);

/** Damage type and ability of a weapon in this stronghold. */
const arms = (value: number) => PACKS[state.pack].weapons[value];

// ---------------------------------------------------------------- cards

/** How to deal with a card: with the weapon you hold, that weapon and its ability together, or neither. */
type Attack = "held" | "ability" | "bare";

/** The line under a card: a weapon's damage type, or what a bad guy is weak to or resists. */
function traitLine(rc: RoomCard): { cls: string; short: string; text: string; icon: string } | null {
  if (roomRole(rc) === "weapon") {
    const type = arms(roomValue(rc)).type;
    return { cls: "", short: cap(type), text: cap(type), icon: art.typeIcon(type) };
  }
  const t = traitOf(rc);
  return t && { cls: t.kind, short: t.kind === "weak" ? "Weak" : "Resists", text: `${t.kind === "weak" ? "Weak to" : "Resists"} ${t.type}`, icon: art.typeIcon(t.type) };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function describe(rc: RoomCard): { cls: string; name: string; effect: string; label: string; rank: string; suit: string; picture: string } {
  const card = effective(rc);
  const role = roomRole(rc)!;
  const v = roomValue(rc);
  const effect = role === "badGuy" ? `${v} damage` : role === "potion" ? `Heals ${v}` : `Power ${v}`;
  if (isBBEG(rc)) {
    return { cls: "badGuy bbeg", name: isFused(rc.card) ? "The BBEG, fused" : "The BBEG", effect, label: `The BBEG, ${effect}`, rank: "15", suit: "", picture: art.bbeg() };
  }
  const mimic = rc.card.kind === "joker";
  const suit = card && card.kind === "suited" ? card.suit : "♠";
  const rank = card && card.kind === "suited" ? card.rank : "";
  const picture = role === "weapon" ? art.weapon(v) : role === "potion" ? art.potion(v) : art.monster(suit as "♠" | "♣", rank as Rank);
  const name = role === "weapon" ? art.weaponName(v) : role === "potion" ? "Potion" : art.monsterName(suit as "♠" | "♣", rank as Rank);
  return {
    cls: `${role} ${suit === "♣" ? "club" : ""} ${mimic ? "mimic" : ""}`,
    name,
    effect,
    label: `${mimic ? "Mimic copying " : ""}${name}, ${card ? cardLabel(card) : ""}, ${effect}`,
    rank,
    suit,
    picture,
  };
}

function buildCard(rc: RoomCard, order: number, dealing: boolean): HTMLElement {
  const d = describe(rc);
  const trait = traitLine(rc);
  const el = document.createElement("button");
  el.className = `card ${d.cls} ${dealing ? "dealing" : ""}`;
  el.dataset.id = rc.card.id;
  el.style.setProperty("--o", String(order));
  el.setAttribute("aria-label", d.label);
  el.innerHTML = `<span class="solid">
      <span class="back">${art.d20()}</span>
      <span class="face"><span class="corner">${d.rank}<small>${d.suit}</small></span><span class="tags">${rc.card.kind === "joker" && !isBBEG(rc) ? `<i class="copy">Mimic</i>` : ""}</span>${d.picture}
        <span class="plate"><b>${d.name}</b><em>${d.effect}</em>${trait ? `<i class="trait ${trait.cls}"><span>${trait.short}</span>${trait.icon}</i>` : ""}</span><span class="foil"></span>
        ${rc.card.kind === "joker" ? `<span class="true-face">${art.chest()}<b>Mimic</b></span>` : ""}</span>
    </span>`;
  if (dealing) setTimeout(() => el.classList.remove("dealing"), 2200);
  return el;
}

const cardEl = (id: string | null) => (id ? document.querySelector<HTMLElement>(`#cards .card[data-id="${id}"]`) : null);
const slotEl = (i: number) => $(`.slot[data-slot="${i}"]`);
const indexOf = (id: string) => state.room.findIndex((rc) => rc.card.id === id);

/** Lay out a new room. `kept` is the card carried over; everything else is dealt from the deck. */
function dealRoom(kept: string | null): void {
  const keptEl = cardEl(kept);
  const from = keptEl?.getBoundingClientRect();
  document.querySelectorAll("#cards .slot").forEach((s) => s.replaceChildren());
  slots = [0, 1, 2, 3].map((i) => state.room[i]?.card.id ?? null);
  let order = 0;
  state.room.forEach((rc, i) => {
    const el = rc.card.id === kept && keptEl ? keptEl : buildCard(rc, order++, true);
    slotEl(i).replaceChildren(el);
    if (el === keptEl && from) fx.slideFrom(el, from);
    else {
      const [px, py] = fx.centre($("#pile"));
      const [sx, sy] = fx.centre(slotEl(i));
      el.style.setProperty("--fx", `${px - sx}px`);
      el.style.setProperty("--fy", `${py - sy}px`);
      after(order * 110 + 480, () => {
        const r = slotEl(i).getBoundingClientRect();
        fx.dust(r.left + r.width / 2, r.bottom, r.width);
      });
    }
  });
  $("#cards").dataset.count = String(state.room.length);
  updateCaptions();
}

// ---------------------------------------------------------------- heads-up display

let heldId: string | null = null; // the weapon already in hand, so only new ones animate in

let heldHealth: number | null = null; // health still on show while an attack is in the air
const shownHealth = () => heldHealth ?? state.health;

function renderHealth(): void {
  const health = shownHealth();
  $("#hpnum").textContent = String(health);
  $("#hp").style.setProperty("--hp", String(health));
  $("#hp").classList.toggle("low", health <= 5);
  document.body.classList.toggle("danger", health <= 5 && state.status === "playing");
  preview(null);
}

function renderHud(): void {
  const need = interactionsNeeded(state);
  const left = need - state.interactions;
  const last = state.deck.length === 0;
  $("#rooms").textContent = String(state.rooms);
  $("#deckcount").textContent = String(state.deck.length);
  $("#titleseed").textContent = state.seed;
  $("#effects").textContent = fx.effectsOn() ? "Effects on" : "Effects off";
  document.body.classList.toggle("boss-room", state.room.some(isBBEG));
  setDepth(Math.min(1, 1 - state.deck.length / DECK_START));
  const candles = $("#candles");
  if (candles.childElementCount !== need) candles.innerHTML = "<i></i>".repeat(need);
  [...candles.children].forEach((c, i) => c.classList.toggle("out", i < state.interactions));
  const rc = open ? state.room[indexOf(open)] : undefined;
  const ask = rc && { badGuy: `Fight the ${nameOf(rc)} with what?`, weapon: `Take the ${nameOf(rc)}?`, potion: "Use this potion?" }[roomRole(rc)!];
  document.body.classList.toggle("picking", !!open);
  document.querySelectorAll<HTMLElement>("#cards .card").forEach((el) => el.classList.toggle("selected", el.dataset.id === open));
  $("#prompt").textContent = ask ? ask : last ? `Last room. Clear ${left === 1 ? "the last card" : `all ${left} cards`} to escape.` : `Deal with ${left} more ${left === 1 ? "card" : "cards"}.`;
  const pile = Math.ceil(state.deck.length / 14);
  $("#pile").dataset.size = String(pile);

  const fleeBtn = $<HTMLButtonElement>("#flee");
  fleeBtn.disabled = !canFlee(state);
  const why = state.interactions > 0 ? "You're committed" : last ? "Nowhere left to run" : state.fledLastRoom ? "Too tired to flee again" : state.trapped ? "You can't get away" : ["Flee", ...fleeCosts()].join(", ");
  fleeBtn.innerHTML = `<span>${why}</span>`;
  $("#ticker").textContent = [...state.log].reverse().find((l) => !/^Room \d+\.$/.test(l)) ?? "";
  $("#loglist").innerHTML = state.log.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
  $("#cards").classList.toggle("stunned", state.silenced);
  renderHand();
  updateCaptions();
  renderHealth();
}

/** What running away would cost you. Only what's in this room: nothing about the next one. */
function fleeCosts(): string[] {
  if (!canFlee(state)) return [];
  const { state: gone } = partings(state);
  const lost = state.health - gone.health;
  const others = gone.triggers.map((t) => abilityOf(state.room[indexOf(t.id)])!.cost).filter((c) => c !== undefined);
  return [...(lost ? [`lose ${lost} health`] : []), ...others];
}

/** Your hand: the one weapon you're holding, which opens to show its ability. */
function renderHand(): void {
  const w = state.weapon;
  const hand = $("#hand");
  if (w) {
    const ability = weaponAbility(state)!;
    const note = canUseAbility(state) ? (ability.charge ? `${ability.name} is unused` : `Use ${ability.name}`) : "";
    hand.innerHTML = `<button class="arm held ${w.card.id === heldId ? "" : "arrive"}" data-act="hand" aria-label="${art.weaponName(w.value)}, power ${w.value}, durability ${durability(w)}. ${note}">${art.weapon(w.value)}<span><b>Power ${w.value}</b><small>Durability ${durability(w)}</small><i class="edge"><i style="width:${(durability(w) / BBEG_VALUE) * 100}%"></i></i>${note ? `<small class="ready">${note}</small>` : ""}</span></button>`;
  } else hand.innerHTML = `<div class="arm">${art.fist()}<span><b>Bare hands</b><small>No weapon</small></span></div>`;
  heldId = w?.card.id ?? null;
  const flask = $("#flask");
  flask.classList.toggle("spent", state.potionUsed);
  flask.innerHTML = `${art.potion(state.potionUsed ? 0 : 8)}<span>${state.potionUsed ? "No more healing here" : "Potion ready"}</span>`;
}

/** Card captions that depend on what you're holding or have already drunk. */
function updateCaptions(): void {
  for (const rc of state.room) {
    const el = cardEl(rc.card.id);
    if (!el) continue;
    const role = roomRole(rc);
    const d = describe(rc);
    const wasted = role === "potion" && state.potionUsed;
    const change = roomValue(rc) - baseValue(rc);
    const effect = wasted ? "No healing" : d.effect;
    const trait = traitLine(rc);
    const match = role === "badGuy" && state.weapon ? matchup(arms(state.weapon.value).type, rc) : null;
    const label = trait ? `${d.label}, ${trait.text.toLowerCase()}` : d.label;
    el.classList.toggle("wasted", wasted);
    el.classList.toggle("exposed", match === "weak");
    el.classList.toggle("guarded", match === "resists");
    const em = el.querySelector(".plate em")!;
    em.textContent = effect;
    em.className = change > 0 ? "up" : change < 0 ? "down" : "";
    el.setAttribute("aria-label", wasted ? `${label}, but no healing in this room` : label);
  }
}

/** Show what a choice would do to your health, before you commit. */
function preview(after: number | null): void {
  const hp = $("#hp");
  const health = shownHealth();
  const show = after !== null && after !== health;
  hp.classList.toggle("previewing", show);
  hp.classList.toggle("fatal", show && after === 0);
  hp.style.setProperty("--after", String(show ? after : health));
  $("#hptext").textContent = !show ? `${health} of ${MAX_HEALTH} health` : after === 0 ? "This will kill you" : `${health} to ${after}`;
}

// ---------------------------------------------------------------- looking at a card before playing it

/** Pick up a card (or your weapon): it rises and glows, its choices arc in around its corner, and the panel at the bottom explains it. */
function peek(what: string, viaKeyboard = false): void {
  if (open === what) return closePeek();
  foldOrbs(); // from the card you were looking at before, if any
  open = what;
  openedAt = performance.now();
  $("#peek").hidden = false;
  renderPeek();
  renderHud();
  placeOrbs(true);
  if (viaKeyboard) document.querySelector<HTMLElement>(".orb.go:not(:disabled), .choices .go:not(:disabled)")?.focus();
}

/** How each circle expands from the corner, kept so it can go back the same way. */
const fans = new WeakMap<Element, { frames: Keyframe[]; opening?: Animation }>();
const FAN_MS = 340;

/**
 * Set the choices out as circles hugging the card's bottom-right corner, always the same distance apart:
 * one sits just inside the corner, two either side of it, three in an arc round it. With `arrive` they start as one circle,
 * where a single one would rest, and expand from there.
 */
function placeOrbs(arrive = false): void {
  const orbs = [...document.querySelectorAll<HTMLElement>("#orbs .orb")];
  if (!orbs.length || !open || indexOf(open) < 0) return;
  const slot = slotEl(slots.indexOf(open)).getBoundingClientRect();
  const size = Math.min(108, Math.max(66, slot.width * 0.36));
  const step = orbs.length > 1 ? 90 / (orbs.length - 1) : 0; // degrees between neighbours, from the right edge to the bottom edge
  const reach = step ? (size * 1.1) / (2 * Math.sin((step * Math.PI) / 360)) : 0; // puts neighbours exactly 1.1 circles apart
  // With more than one, the bottom circle hangs off the card. Lift the card if the panel would cover it.
  const lift = Math.max(0, slot.bottom + (step ? size / 2 : 0) + 10 - $("#peek").offsetTop);
  cardEl(open)!.style.setProperty("--lift", `${lift}px`);
  const x = Math.min(slot.right, document.documentElement.clientWidth - size / 2 - 6);
  const y = slot.bottom - lift;
  const inset = size / 2 + 8;
  const home = [slot.right - inset, y - inset]; // tucked inside the corner
  /** `out` runs from 0, the single circle's place, to 1, this circle's own place in the arc. */
  const spot = (angle: number, out = 1) => {
    const a = (angle * Math.PI) / 180; // 90 = straight up from the corner, 180 = straight left
    const [toX, toY] = step ? [x + Math.cos(a) * reach, y - Math.sin(a) * reach] : home;
    return `translate(${home[0] + (toX - home[0]) * out - size / 2}px, ${home[1] + (toY - home[1]) * out - size / 2}px)`;
  };
  orbs.forEach((orb, i) => {
    orb.style.width = orb.style.height = `${size}px`;
    orb.style.setProperty("--d", `${size}px`);
    orb.style.zIndex = String(orbs.length - i);
    orb.style.transform = spot(90 + step * i);
    // One circle pops up inside the corner, then they all expand out of it.
    const frames = Array.from({ length: 31 }, (_, n) => {
      const pop = 1 - (1 - Math.min(1, n / 9)) ** 2;
      const spread = 1 - (1 - Math.max(0, (n / 30 - 0.25) / 0.75)) ** 3;
      return { transform: `${spot(90 + step * i, spread)} scale(${pop})` };
    });
    fans.set(orb, { frames, opening: arrive && fx.effectsOn() ? orb.animate(frames, { duration: FAN_MS, fill: "backwards" }) : fans.get(orb)?.opening });
  });
}

/** Put the circles away: they pull back into one inside the corner, which shrinks to nothing. */
function foldOrbs(): void {
  const orbs = [...$("#orbs").children];
  $("#orbs").hidden = true;
  if (!orbs.length || !fx.effectsOn()) return $("#orbs").replaceChildren();
  // If they were still opening, fold from however far they'd got.
  const got = orbs.map((orb) => {
    const a = fans.get(orb)?.opening;
    return a?.playState === "running" ? Number(a.currentTime ?? 0) / FAN_MS : 1;
  });
  const leaving = document.createElement("div");
  leaving.className = "orbs leaving";
  leaving.inert = true;
  leaving.append(...orbs);
  $("#orbs").before(leaving);
  orbs.forEach((orb, i) => {
    const fan = fans.get(orb);
    if (!fan) return;
    fan.opening?.cancel();
    const path = fan.frames.slice(0, Math.max(2, Math.round(got[i] * fan.frames.length))).reverse();
    orb.animate(path, { duration: 230 * got[i] + 1, fill: "forwards" });
  });
  setTimeout(() => leaving.remove(), 240);
}
addEventListener("resize", () => placeOrbs());
addEventListener("scroll", () => placeOrbs(), { passive: true });

function closePeek(): void {
  if (!open) return;
  open = null;
  $("#peek").hidden = true;
  foldOrbs();
  document.querySelectorAll<HTMLElement>("#cards .selected").forEach((el) => el.classList.remove("selected"));
  document.body.classList.remove("picking");
  preview(null);
  renderHud();
}

const nameOf = (rc: RoomCard) => (isBBEG(rc) ? "BBEG" : describe(rc).name);

/** Where a choice leaves your health. */
function outcome(after: number): string {
  if (after <= 0) return `<span class="fatal">This will kill you</span>`;
  return after === state.health ? `Stay at ${after} health` : `${state.health} to ${after} health`;
}

/** Everything else this choice would set off, from the cards you'd leave behind. Never gives away cards still in the deck. */
function sideEffects(i: number, withWeapon: boolean): string {
  const id = state.room[i].card.id;
  const seen = resolve(state, i, withWeapon).triggers.filter((t) => t.id !== id && t.when !== "dealt");
  return seen.map((t) => {
    const rc = state.room.find((x) => x.card.id === t.id)!;
    return `<li><b>${nameOf(rc)}, ${t.name}.</b> ${abilityOf(rc)!.text}.</li>`;
  }).join("");
}

function renderPeek(): void {
  const w = state.weapon;
  const held = weaponAbility(state);
  let body = "";
  let buttons = "";
  let orbs = "";
  const results: string[] = [];
  /** A circle on the card, and a line in the panel saying where it leaves you. */
  const choose = (weapon: Attack, picture: string, label: string, name: string, after: number | null, on = true) => {
    const fatal = after !== null && after <= 0;
    orbs += `<button class="orb ${weapon === "ability" ? "charge" : "go"} ${fatal ? "fatal" : ""}" data-weapon="${weapon}" aria-label="${name}: ${label}" ${on ? "" : "disabled"}>${picture}<b>${label}</b></button>`;
    if (after !== null) results.push(`<li><b>${name}:</b> ${outcome(after)}</li>`);
  };
  if (open === "hand" && w && held) {
    const type = arms(w.value).type;
    const usable = canUseAbility(state);
    const why = w.abilityUsed ? "Already used with this weapon." : usable ? (held.charge ? "Pick a bad guy to use it on." : "") : (held.idle ?? "");
    body = `${art.weapon(w.value)}<div><h2>${art.weaponName(w.value)}</h2><p class="big">Power ${w.value}, durability ${durability(w)}</p></div>
      <ul><li>${art.typeIcon(type)} ${cap(type)} damage</li><li class="ability"><b>${held.name}, once per weapon.</b> ${held.text}.</li>${why ? `<li class="warn">${why}</li>` : ""}</ul>`;
    // One that changes a hit needs someone to hit, so it's a circle on the bad guy's card instead.
    if (!held.charge) buttons = `<button class="go" data-act="ability" ${usable ? "" : "disabled"}><b>Use ${held.name}</b></button>`;
  } else {
    const i = open ? indexOf(open) : -1;
    if (i < 0) return;
    const rc = state.room[i];
    const d = describe(rc);
    const role = roomRole(rc)!;
    const v = roomValue(rc);
    const change = v - baseValue(rc);
    const trait = traitLine(rc);
    const ability = abilityOf(rc);
    const lines: string[] = [];
    if (change) lines.push(`<li>Normally ${baseValue(rc)}. Abilities have changed it by ${change > 0 ? "+" : "−"}${Math.abs(change)}.</li>`);
    if (rc.card.kind === "joker" && !isBBEG(rc)) lines.push(`<li>A mimic, copying the next card in the deck.</li>`);
    if (trait) lines.push(`<li class="${trait.cls}">${trait.icon} ${trait.text}${role === "weapon" ? " damage" : ""}</li>`);
    const after = (withWeapon = false) => resolve(state, i, withWeapon).health;
    if (role === "badGuy") {
      if (ability) lines.push(`<li class="ability"><b>${ability.name}.</b> ${state.silenced ? "Stunned, so it won't go off in this room." : `${ability.text}.`}</li>`);
      if (isBBEG(rc)) lines.push(`<li>Abilities can't change it. Beat it and escape to top the scoreboard.</li>`);
      if (w) {
        const can = canUseWeapon(state, rc);
        const match = matchup(arms(w.value).type, rc);
        const weapon = art.weaponName(w.value);
        if (!can) lines.push(`<li class="warn">Your ${weapon.toLowerCase()} is too worn to hit this. Its durability is ${durability(w)} and this does ${v} damage.</li>`);
        else if (match === "resists") lines.push(`<li class="warn">Resisted: your ${weapon.toLowerCase()} only has ${powerAgainst(w, rc)} power here.</li>`);
        else if (match === "weak") lines.push(`<li class="weak">Your ${weapon.toLowerCase()} hits its weakness, however worn it is.</li>`);
        if (held!.charge && canUseAbility(state) && (can || held!.hitsAnything)) {
          lines.push(`<li class="ability"><b>Your ${held!.name}, once per weapon.</b> ${held!.text}.</li>`);
          const armed = useAbility(state);
          choose("ability", art.spark(), held!.name, `With ${held!.name}`, resolve(armed, i, true).health);
        }
        choose("held", art.weapon(w.value), can ? `Take ${blow(state, rc, true).damage}` : "Too worn", weapon, can ? after(true) : null, can);
      }
      choose("bare", art.fist(), `Take ${blow(state, rc, false).damage}`, "Bare hands", after());
    } else if (role === "weapon") {
      const ab = arms(v).ability;
      lines.push(`<li class="ability"><b>${ab.name}, once per weapon.</b> ${ab.text}.</li>`);
      if (rc.battered) lines.push(`<li class="warn">Battered: it only has 9 durability.</li>`);
      if (w) lines.push(`<li class="warn">Replaces your ${art.weaponName(w.value).toLowerCase()} (power ${w.value}, durability ${durability(w)}).</li>`);
      choose("bare", art.weapon(v), "Take it", art.weaponName(v), null);
      results.push(`<li><b>Power ${v}</b>, durability ${rc.battered ? 9 : 15}</li>`); // the circle covers this on the card
    } else {
      const heals = after() - state.health;
      const none = state.potionUsed || v === 0;
      if (state.potionUsed) lines.push(`<li class="warn">Potions can't heal you any more in this room.</li>`);
      else lines.push(`<li>Only the first potion you drink in each room heals you.</li>`);
      if (!none && v > MAX_HEALTH - state.health) lines.push(`<li class="warn">You can't go above ${MAX_HEALTH}, so some of it is wasted.</li>`);
      const pour = none || heals <= 0;
      choose("bare", art.potion(v), pour ? "Pour out" : "Drink", pour ? "Pour it out" : "Drink it", after());
    }
    const extra = sideEffects(i, false);
    body = `${results.length ? `<ul class="results">${results.join("")}</ul>` : ""}<ul>${lines.join("")}</ul>${extra ? `<div class="also"><h3>This also sets off</h3><ul>${extra}</ul></div>` : ""}`;
  }
  $("#peek").innerHTML = `<div class="peek-in">${body}${buttons ? `<div class="choices">${buttons}</div>` : ""}</div>`;
  $("#orbs").hidden = !orbs;
  $("#orbs").innerHTML = orbs;
  placeOrbs();
}

/** Hovering over a button in the panel shows its result on the health bar too. */
function previewFor(target: Element | null): void {
  const el = target?.closest<HTMLButtonElement>("#orbs [data-weapon]");
  const i = open ? indexOf(open) : -1;
  if (!el || el.disabled || i < 0 || state.status !== "playing") return preview(null);
  const how = el.dataset.weapon as Attack;
  preview(resolve(how === "ability" ? useAbility(state) : state, i, how !== "bare").health);
}

// ---------------------------------------------------------------- playing

function lock(ms: number): void {
  lockedUntil = fx.effectsOn() ? performance.now() + ms : 0;
}

/** Float the names of abilities over the cards that set them off. */
function showTriggers(list: Trigger[], where: (id: string) => Element | null): void {
  list.forEach((t, n) => {
    const el = where(t.id);
    if (!el) return;
    const [x, y] = fx.centre(el);
    after(n * 220, () => fx.floatText(t.name, "ability", x, y + 40));
  });
}
/** The new room is on the table. `was` is your health before it was dealt, in case something in it hurt you. */
function dealtNow(was: number): void {
  heldHealth = null;
  renderHealth();
  showTriggers(state.triggers.filter((t) => t.when === "dealt"), cardEl);
  if (state.health >= was) return;
  fx.floatText(`−${was - state.health}`, "hurt", innerWidth / 2, innerHeight / 2);
  fx.pulse(document.body, "jolt", 520);
  fx.pulse($("#hp"), "hit", 500);
}

function banner(text: string, cls = ""): void {
  const b = $("#banner");
  b.className = `banner ${cls}`;
  b.innerHTML = `<span data-t="${text}">${text}</span>`;
  fx.pulse(b, "show", 1500);
}

function announceRoom(followed = false): void {
  if (followed) banner("It follows you", "boss");
  else if (state.room.some(isBBEG)) banner("The BBEG is here", "boss");
  else banner(state.deck.length === 0 ? "The last room" : `Room ${state.rooms}`);
}

function playCard(i: number, how: Attack): void {
  const withWeapon = how !== "bare";
  const special = how === "ability" ? weaponAbility(state) : null;
  const before = special ? useAbility(state) : state;
  const rc = before.room[i];
  const next = interact(before, i, withWeapon);
  if (next === before) return;
  closePeek();
  const id = rc.card.id;
  const el = cardEl(id);
  const spot = el && fx.centre(el);
  const role = roomRole(rc);
  const { health } = resolve(before, i, withWeapon); // before anything in the next room gets to you
  const change = health - before.health;
  state = next;

  let hit = 0; // when the animation lands: damage, healing and what follows wait for it
  if (el && fx.effectsOn()) {
    const [x, y] = fx.centre(el);
    if (role === "badGuy") {
      hit = next.status === "lost" ? collapse(el) : strike(el, before.pack, withWeapon ? before.weapon!.value : null, isBBEG(rc), fx.centre($("#hand")));
      after(hit, () => {
        fx.floatText(change ? String(change).replace("-", "−") : "No damage", change ? "hurt" : "gain", x, y);
        const match = withWeapon ? matchup(arms(before.weapon!.value).type, rc) : null;
        if (special) fx.floatText(`${special.name}!`, "ability", x, y - 150);
        if (match && !(match === "resists" && special?.unresisted)) fx.floatText(match === "weak" ? "Weakness!" : "Resisted", match, x, y - 90);
        if (change) fx.pulse(document.body, change <= -8 ? "quake" : "jolt", 520);
        if (change) fx.pulse($("#hp"), "hit", 500);
      });
    } else if (role === "potion" && before.potionUsed) {
      fx.splitCard(el);
      fx.floatText("No healing", "gain", x, y);
    } else if (role === "potion") {
      hit = drink(el, $("#hp"));
      after(hit, () => {
        fx.burst(...fx.centre($("#hp")), "heal", 30);
        fx.floatText(change > 0 ? `+${change}` : "No change", "heal", x, y);
        fx.pulse($("#hp"), "healed", 800);
      });
    } else {
      const old = document.querySelector<HTMLElement>("#hand .held");
      if (old) fx.toss(old);
      claim(el, $("#hand"));
      fx.floatText(art.weaponName(roomValue(rc)), "gain", x, y);
    }
  }
  const later = next.health !== health ? health : null; // what to show until the next room is dealt
  heldHealth = hit ? before.health : later;
  if (hit) {
    after(hit, () => {
      heldHealth = later;
      renderHealth();
    });
  }
  el?.remove();
  after(hit + 250, () => {
    const mine = next.triggers.find((t) => t.id === id && t.when !== "dealt");
    if (mine && spot) fx.floatText(mine.name, "ability", spot[0], spot[1] + 110);
    showTriggers(next.triggers.filter((t) => t.id !== id && t.when !== "dealt"), cardEl);
  });
  slots = slots.map((s) => (s === id ? null : s));

  if (next.rooms !== before.rooms) {
    // The one card left over follows you, unless it's a mimic, which shuffles back into the deck. A fused BBEG follows like any other card.
    const leftover = before.room.find((c) => c.card.id !== id);
    const kept = leftover && (leftover.card.kind !== "joker" || isFused(leftover.card)) && next.room.some((c) => c.card.id === leftover.card.id) ? leftover.card.id : null;
    const gone = leftover && !kept ? cardEl(leftover.card.id) : null;
    if (gone) fx.flyTo(gone, $("#pile"), 0, -300);
    // Give an ability that just went off a moment to be read before the room changes.
    const pause = next.triggers.some((t) => t.when !== "dealt") ? 900 : 320;
    lock(hit + pause + (later === null ? 830 : 1000));
    after(hit + pause, () => {
      walk();
      announceRoom(!!leftover && isFused(leftover.card));
      dealRoom(kept);
      after(900, () => dealtNow(health));
    });
  } else lock(hit + 160);
  renderHud();
  if (state.status !== "playing") finish(hit + (isBBEG(rc) && next.status === "won" ? 1500 : 0));
}

function runAway(blink = false): void {
  if (!(blink ? canUseAbility(state) : canFlee(state))) return;
  closePeek();
  const before = state;
  state = blink ? useAbility(state) : flee(state);
  const { state: gone, follow } = partings(before);
  const lost = before.health - gone.health;
  const [x, y] = [innerWidth / 2, innerHeight / 2];
  if (lost > 0) {
    fx.floatText(`−${lost}`, "hurt", x, y);
    fx.pulse(document.body, "jolt", 520);
  }
  gone.triggers.forEach((t, n) => after(n * 220, () => fx.floatText(t.name, "ability", x, y + 100 + n * 60)));
  if (state.status !== "playing") {
    renderHud();
    return finish(0);
  }
  const kept = follow[0]?.card.id ?? null; // it comes with you
  document.querySelectorAll<HTMLElement>("#cards .card").forEach((el, i) => {
    if (el.dataset.id === kept) return;
    fx.flyTo(el, $("#pile"), i * 60, i % 2 ? 180 : -180);
    el.remove();
  });
  if (state.health !== gone.health) heldHealth = gone.health;
  lock(1250);
  fx.speedLines();
  walk(true);
  after(320, () => {
    announceRoom(!!kept);
    dealRoom(kept);
    after(900, () => dealtNow(gone.health));
  });
  renderHud();
}

/** Use a weapon ability that happens at once. The ones that change a hit go through playCard. */
function fireAbility(): void {
  if (!canUseAbility(state)) return;
  const { name, charge, flees } = weaponAbility(state)!;
  if (charge) return;
  if (flees) return runAway(true);
  const before = state;
  state = useAbility(state);
  closePeek();
  const [x, y] = fx.centre($("#cards"));
  fx.floatText(`${name}!`, "gain", x, y);
  fx.burst(...fx.centre($("#hand")), state.health > before.health ? "heal" : "gold", 26);
  if (state.health > before.health) fx.pulse($("#hp"), "healed", 800);
  renderHud();
}

/** Run a step after a beat, or at once with effects off. Dropped if a new game starts first. */
let gameNo = 0;
function after(ms: number, step: () => void): void {
  const n = gameNo;
  if (!fx.effectsOn()) return step();
  setTimeout(() => n === gameNo && step(), ms);
}

function begin(seed: string, pack = state.pack): void {
  gameNo++;
  state = newGame(seed, pack);
  decorate(pack);
  recorded = false;
  heldId = null;
  heldHealth = state.health < MAX_HEALTH ? MAX_HEALTH : null; // something in the first room may hurt you
  const url = new URL(location.href);
  url.searchParams.set("seed", seed);
  if (pack === "castle") url.searchParams.delete("in");
  else url.searchParams.set("in", pack);
  history.replaceState(null, "", url);
  document.body.classList.remove("won", "lost");
  standUp();
  if ($<HTMLDialogElement>("#end").open) $<HTMLDialogElement>("#end").close();
  closePeek();
  walk(true);
  announceRoom();
  dealRoom(null);
  renderHud();
  after(900, () => dealtNow(MAX_HEALTH));
  lock(state.health < MAX_HEALTH ? 1000 : 700);
}

// ---------------------------------------------------------------- endings

function finish(wait: number): void {
  const won = state.status === "won";
  document.body.classList.add(won ? "won" : "lost");
  const falling = document.body.classList.contains("falling"); // let yourself hit the floor first
  after(wait + (won ? 700 : falling ? FALL + 100 : 800), () => {
    renderEnd();
    $<HTMLDialogElement>("#end").showModal();
    if (won) fx.treasureRain();
    if (won) fx.fireworks();
  });
}

function renderEnd(): void {
  const won = state.status === "won";
  const word = won ? "You escaped" : "You fell";
  const runs = loadRuns().filter((r) => r.seed === state.seed && (r.pack ?? "castle") === state.pack).sort(compareRuns).slice(0, 6);
  const dialog = $("#end");
  dialog.className = `end ${won ? "win" : "lose"}`;
  dialog.innerHTML = `<div class="rays"></div><div class="end-in">
    <h2 data-t="${word}">${word}</h2>
    ${state.slewBBEG ? `<div class="trophy">${art.bbeg()}<p>${won ? "And you defeated the BBEG!" : "You defeated the BBEG, but it only counts if you escape."}</p></div>` : ""}
    <p class="result">${won ? `Out in <b>${state.rooms}</b> rooms with <b>${state.health}</b> health left.` : `You made it to room <b>${state.rooms}</b>, with <b>${state.deck.length}</b> cards still in the deck.`}</p>
    ${recorded ? `<p class="saved">Run saved.</p>` : `<form id="save"><label for="name">Your name</label><input id="name" maxlength="20" required autocomplete="nickname" value="${escapeHtml(localStorage.getItem("stronghold-name") ?? "")}"/><button class="plain">Save run</button></form>`}
    ${runs.length ? `<ol class="board">${runs.map((r) => `<li><b>${escapeHtml(r.name)}</b><span>${isSlayer(r) ? "BBEG slayer, " : ""}${r.won ? `escaped in ${r.rooms} rooms` : `fell in room ${r.rooms}`}</span></li>`).join("")}</ol>` : ""}
    <div class="row"><button class="molten" data-act="retry"><span>Play this seed again</span></button><button class="plain" data-act="new">New game</button><button class="plain" data-act="share">Copy challenge link</button></div>
    <p class="seed">${PACKS[state.pack].name}, seed ${escapeHtml(state.seed)}</p></div>`;
}

// ---------------------------------------------------------------- input

function act(name: string, el: HTMLElement): void {
  if (name === "enter") {
    started = true;
    $("#title").classList.add("open");
    $("#title").inert = true;
    setTimeout(() => ($("#title").hidden = true), fx.effectsOn() ? 1400 : 0); // not after(): begin() would cancel it
    after(450, () => begin(state.seed));
  } else if (name === "rules" || name === "log") $<HTMLDialogElement>(`#${name}`).showModal();
  else if (name === "effects") {
    fx.toggleEffects();
    renderHud();
  } else if (name === "hand") peek("hand", el.matches(":focus-visible"));
  else if (name === "ability") fireAbility();
  else if (name === "flee") runAway();
  else if (name === "retry") begin(state.seed);
  else if (name === "new") $<HTMLDialogElement>("#packs").showModal();
  else if (name === "share") {
    const done = (msg: string) => (el.textContent = msg);
    navigator.clipboard ? navigator.clipboard.writeText(location.href).then(() => done("Link copied"), () => done("Copy the address bar")) : done("Copy the address bar");
  }
}

function focusNext(): void {
  setTimeout(() => state.status === "playing" && document.querySelector<HTMLElement>("#cards .card")?.focus(), fx.effectsOn() ? 420 : 0);
}

document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  const el = target.closest<HTMLButtonElement>("button");
  if (open && !target.closest("#peek, .orb") && !el?.dataset.id && el?.dataset.act !== "hand") closePeek(); // a click anywhere else lets go
  if (!el || el.disabled) return;
  const viaKeyboard = e.detail === 0;
  // The second tap of a double tap must not press a button that has only just appeared under the finger.
  if (!viaKeyboard && el.closest(".choices, .orb") && performance.now() - openedAt < 350) return;
  const game = el.dataset.id || el.dataset.weapon || ["flee", "hand", "ability"].includes(el.dataset.act ?? "");
  if (game && (performance.now() < lockedUntil || state.status !== "playing")) return;
  if (el.dataset.pack) {
    const pack = el.dataset.pack as PackId;
    if (el.closest("dialog")) {
      $<HTMLDialogElement>("#packs").close();
      return begin(randomSeed(), pack);
    }
    state = newGame(state.seed, pack); // still on the title screen: just look at it
    decorate(pack);
  } else if (el.dataset.id) peek(el.dataset.id, viaKeyboard);
  else if (el.dataset.weapon && open) {
    playCard(indexOf(open), el.dataset.weapon as Attack);
    if (viaKeyboard) focusNext();
  } else if (el.dataset.act) act(el.dataset.act, el);
});

document.addEventListener("keydown", (e) => {
  if (!started || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (document.querySelector("dialog[open]") || (e.target as HTMLElement).matches("input")) return;
  if (e.key === "Escape" && open) {
    const was = cardEl(open);
    closePeek();
    return was?.focus();
  }
  if (performance.now() < lockedUntil || state.status !== "playing") return;
  if (/^[1-4]$/.test(e.key)) {
    const id = slots[Number(e.key) - 1];
    if (id) peek(id, true);
  } else if (e.key.toLowerCase() === "w" && state.weapon) peek("hand", true);
  else if (e.key.toLowerCase() === "f") runAway();
});

document.addEventListener("submit", (e) => {
  if ((e.target as HTMLElement).id !== "save") return;
  e.preventDefault();
  const name = $<HTMLInputElement>("#name").value.trim() || "Adventurer";
  localStorage.setItem("stronghold-name", name);
  saveRun({ name, pack: state.pack, seed: state.seed, won: state.status === "won", slewBBEG: state.slewBBEG, rooms: state.rooms, health: state.health, at: new Date().toISOString() });
  recorded = true;
  renderEnd();
});

// Finished games stay on the end screen: Escape shouldn't drop you onto a dead table.
$("#end").addEventListener("cancel", (e) => e.preventDefault());

document.addEventListener("pointerover", (e) => previewFor(e.target as Element));
document.addEventListener("focusin", (e) => previewFor(e.target as Element));

// Cards tilt toward the pointer, and the foil catches the light.
$("#cards").addEventListener("pointermove", (e) => {
  const card = (e.target as Element).closest<HTMLElement>(".card");
  if (!card || e.pointerType === "touch") return;
  const r = slotEl(slots.indexOf(card.dataset.id!)).getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  card.style.setProperty("--mx", x.toFixed(3));
  card.style.setProperty("--my", y.toFixed(3));
});
$("#cards").addEventListener("pointerout", (e) => {
  const card = (e.target as Element).closest<HTMLElement>(".card");
  if (card && !card.contains(e.relatedTarget as Node)) {
    card.style.setProperty("--mx", ".5");
    card.style.setProperty("--my", ".5");
  }
});

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

fx.trailPointer();
renderHud();
