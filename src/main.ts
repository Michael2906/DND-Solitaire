import "@fontsource-variable/grenze-gotisch";
import "@fontsource/grenze/400.css";
import "@fontsource/grenze/600.css";
import "@fontsource/grenze/700.css";
import * as art from "./art";
import { claim, devour, drink, strike } from "./attacks";
import * as fx from "./fx";
import { BBEG_VALUE, type GameState, type Rank, type RoomCard, canFlee, canUseWeapon, cardLabel, durability, effective, flee, interact, interactionsNeeded, isBBEG, isFused, matchup, MAX_HEALTH, newGame, powerAgainst, roomRole, roomValue, traitOf, WEAPON_TYPES } from "./game";
import { bbeg, monster, monsterName } from "./monsters";
import { randomSeed } from "./rng";
import { buildScene, setDepth, walk } from "./scene";
import { compareRuns, isSlayer, loadRuns, saveRun } from "./scores";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const DECK_START = 42; // cards left once the first room is dealt

// The seed lives in the URL (?seed=...) so friends can race the exact same stronghold.
const linkedSeed = new URLSearchParams(location.search).get("seed");
let state: GameState = newGame(linkedSeed || randomSeed());
let slots: (string | null)[] = []; // which card id sits in each place on the table
let picking: string | null = null; // the bad guy we're choosing a weapon for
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
  <div class="banner" id="banner" aria-hidden="true"></div>

  <div class="title" id="title">
    <div class="gate left"></div><div class="gate right"></div>
    <div class="title-in">
      <div class="d20-stage" aria-hidden="true"><div class="d20-solid">${art.d20Solid(118)}</div></div>
      <p class="logo" aria-hidden="true">${[..."Stronghold"].map((ch, i) => `<span data-ch="${ch}" style="--i:${i}">${ch}</span>`).join("")}</p>
      <p class="pitch">The BBEG has you locked in a stronghold with 20 health and nothing else. Fight your way out, one room at a time.</p>
      <button class="molten" data-act="enter"><span>Escape the stronghold</span></button>
      <p class="sub"><button class="link" data-act="rules">How to play</button><span>Seed <b id="titleseed"></b></span></p>
    </div>
  </div>

  <dialog id="rules" class="sheet"><h2>How to play</h2>
    <p>Clear every card from the deck to escape. You start with 20 health and can never have more.</p>
    <ul class="kinds">
      <li>${monster("♠", "9")}<div><b>Bad guys</b> are black cards. Fight bare-handed and take their full value (J 11, Q 12, K 13, A 14), or use a weapon to take that much less.</div></li>
      <li>${art.weapon(9)}<div><b>Weapons</b> are diamonds. You can carry one, so a new one replaces it. Durability is the strongest bad guy it can still fight: 15 when new, then one less than the last one it hit. You can always choose bare hands instead. Click anywhere else to unselect the bad guy.</div></li>
      <li class="types">${(["slashing", "piercing", "bludgeoning", "holy"] as const).map((t) => art.typeIcon(t)).join("")}<div><b>Damage types</b> are slashing, piercing, bludgeoning and holy. If a bad guy is <b class="weak">weak</b> to your weapon, you can hit it however worn the weapon is. If it <b class="resists">resists</b> your weapon, durability still counts and the weapon has half its power, rounded down.</div></li>
      <li>${art.potion(8)}<div><b>Potions</b> are hearts. They heal their value, up to 20. Only the first one you use in each room heals you.</div></li>
      <li>${art.chest()}<div><b>Mimics</b> are jokers. They copy the next card in the deck, so they show you what's coming. Leave one for last and it shuffles away.</div></li>
      <li>${bbeg()}<div><b>The BBEG</b> is a mimic with nothing left to copy, or two mimics in one room. Worth 15, and weak only to holy damage. Beat it and escape to top the scoreboard.</div></li>
    </ul>
    <p>Each room has 4 cards. Deal with 3 and the last one follows you into the next room. In the final room you must clear them all.</p>
    <p>You can flee a room before touching any card, which puts it on the bottom of the deck. You can't flee twice in a row.</p>
    <p class="keys">Keys: <kbd>1</kbd>–<kbd>4</kbd> play a card, <kbd>F</kbd> flee, <kbd>Esc</kbd> unselect a bad guy.</p>
    <form method="dialog"><button class="molten"><span>Got it</span></button></form></dialog>
  <dialog id="log" class="sheet"><h2>The story so far</h2><ol id="loglist"></ol><form method="dialog"><button class="molten"><span>Back to it</span></button></form></dialog>
  <dialog id="end" class="end"></dialog>`;

// ---------------------------------------------------------------- cards

/** The line under a card: a weapon's damage type, or what a bad guy is weak to or resists. */
function traitLine(rc: RoomCard): { cls: string; text: string; icon: string } | null {
  if (roomRole(rc) === "weapon") {
    const type = WEAPON_TYPES[roomValue(rc)];
    return { cls: "", text: cap(type), icon: art.typeIcon(type) };
  }
  const t = traitOf(rc);
  return t && { cls: t.kind, text: `${t.kind === "weak" ? "Weak to" : "Resists"} ${t.type}`, icon: art.typeIcon(t.type) };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function describe(rc: RoomCard): { cls: string; name: string; effect: string; label: string; rank: string; suit: string; picture: string } {
  const card = effective(rc);
  const role = roomRole(rc)!;
  const v = roomValue(rc);
  const effect = role === "badGuy" ? `${v} damage` : role === "potion" ? `Heals ${v}` : `Power ${v}`;
  if (isBBEG(rc)) {
    return { cls: "badGuy bbeg", name: isFused(rc.card) ? "The BBEG, fused" : "The BBEG", effect, label: `The BBEG, ${effect}`, rank: "15", suit: "", picture: bbeg() };
  }
  const mimic = rc.card.kind === "joker";
  const suit = card && card.kind === "suited" ? card.suit : "♠";
  const rank = card && card.kind === "suited" ? card.rank : "";
  const picture = role === "weapon" ? art.weapon(v) : role === "potion" ? art.potion(v) : monster(suit as "♠" | "♣", rank as Rank);
  const name = role === "weapon" ? art.WEAPON_NAMES[v] : role === "potion" ? "Potion" : monsterName(suit as "♠" | "♣", rank as Rank);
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
      <span class="face"><span class="corner">${d.rank}<small>${d.suit}</small></span><span class="tags">${rc.card.kind === "joker" && !isBBEG(rc) ? `<i class="copy">Mimic</i>` : ""}<i class="swap"></i></span>${d.picture}
        <span class="plate"><b>${d.name}</b><em>${d.effect}</em>${trait ? `<i class="trait ${trait.cls}">${trait.icon}<span>${trait.text}</span></i>` : ""}</span><span class="foil"></span>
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
  const fighting = picking ? state.room[indexOf(picking)] : null;
  $("#prompt").textContent = fighting
    ? `Fight the ${isBBEG(fighting) ? "BBEG" : describe(fighting).name} with what?`
    : last
      ? `Last room. Clear ${left === 1 ? "the last card" : `all ${left} cards`} to escape.`
      : `Deal with ${left} more ${left === 1 ? "card" : "cards"}.`;
  const pile = Math.ceil(state.deck.length / 14);
  $("#pile").dataset.size = String(pile);

  const fleeBtn = $<HTMLButtonElement>("#flee");
  fleeBtn.disabled = !canFlee(state);
  const why = state.fledLastRoom ? "Too tired to flee again" : state.interactions > 0 ? "You're committed" : last ? "Nowhere left to run" : "Flee";
  fleeBtn.innerHTML = `<span>${why}</span>`;
  $("#ticker").textContent = [...state.log].reverse().find((l) => !/^Room \d+\.$/.test(l)) ?? "";
  $("#loglist").innerHTML = state.log.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
  document.querySelectorAll<HTMLElement>("#cards .card").forEach((el) => el.classList.toggle("selected", el.dataset.id === picking));
  $("#cards").classList.toggle("picking", !!picking);
  renderHand(fighting);
  updateCaptions();
  document.body.classList.toggle("choosing-arm", !!picking);
  renderHealth();
}

/** Your hand: the one weapon you're holding, or during a fight, the choice between it and bare hands. */
function renderHand(target: RoomCard | null): void {
  const w = state.weapon;
  const hand = $("#hand");
  hand.classList.toggle("choosing", !!target);
  if (target && w) {
    const v = roomValue(target);
    const match = matchup(WEAPON_TYPES[w.value], target);
    hand.innerHTML = `<button class="arm held" data-weapon="held">${art.weapon(w.value)}<span><b>${art.WEAPON_NAMES[w.value]}</b><small>Take ${Math.max(0, v - powerAgainst(w, target))}</small>${match ? `<i class="match ${match}">${match === "weak" ? "Hits its weakness" : `Resisted, power ${powerAgainst(w, target)}`}</i>` : ""}</span></button>
      <button class="arm" data-weapon="bare">${art.fist()}<span><b>Bare hands</b><small>Take ${v}</small></span></button>`;
  } else if (w) {
    hand.innerHTML = `<div class="arm held ${w.card.id === heldId ? "" : "arrive"}">${art.weapon(w.value)}<span><b>Power ${w.value}</b><small class="type">${art.typeIcon(WEAPON_TYPES[w.value])}${cap(WEAPON_TYPES[w.value])}</small><small>Durability ${durability(w)}</small><i class="edge"><i style="width:${(durability(w) / BBEG_VALUE) * 100}%"></i></i></span></div>`;
  } else hand.innerHTML = `<div class="arm">${art.fist()}<span><b>Bare hands</b><small>No weapon</small></span></div>`;
  heldId = w?.card.id ?? null;
  const flask = $("#flask");
  flask.classList.toggle("spent", state.potionUsed);
  flask.innerHTML = `${art.potion(state.potionUsed ? 0 : 8)}<span>${state.potionUsed ? "Potion used this room" : "Potion ready"}</span>`;
}

/** Card captions that depend on what you're holding or have already drunk. */
function updateCaptions(): void {
  for (const rc of state.room) {
    const el = cardEl(rc.card.id);
    if (!el) continue;
    const role = roomRole(rc);
    const d = describe(rc);
    const wasted = role === "potion" && state.potionUsed;
    const swap = role === "weapon" && state.weapon;
    const effect = wasted ? "No healing" : d.effect;
    const trait = traitLine(rc);
    const match = role === "badGuy" && state.weapon ? matchup(WEAPON_TYPES[state.weapon.value], rc) : null;
    const label = trait ? `${d.label}, ${trait.text.toLowerCase()}` : d.label;
    el.classList.toggle("wasted", wasted);
    el.classList.toggle("exposed", match === "weak");
    el.classList.toggle("guarded", match === "resists");
    el.querySelector(".swap")!.textContent = swap ? `Swaps your ${state.weapon!.value}` : "";
    el.querySelector(".plate em")!.textContent = effect;
    el.setAttribute("aria-label", wasted ? `${label}, but no healing: you already drank a potion in this room` : swap ? `${label}, replaces your ${state.weapon!.label}` : label);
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

function previewFor(target: Element | null): void {
  const el = target?.closest<HTMLElement>(".card, .arm");
  if (!el || state.status !== "playing") return preview(null);
  const id = el.dataset.id ?? picking;
  const i = id ? indexOf(id) : -1;
  if (i < 0) return preview(null);
  if (el.dataset.id) return needsChoice(i) ? preview(null) : preview(interact(state, i).health);
  if (el.matches(":disabled")) return preview(null);
  preview(interact(state, i, el.dataset.weapon === "held").health);
}

// ---------------------------------------------------------------- playing

function lock(ms: number): void {
  lockedUntil = fx.effectsOn() ? performance.now() + ms : 0;
}

/** Bad guys need a choice only if your weapon works on them. */
function needsChoice(i: number): boolean {
  return canUseWeapon(state, state.room[i]);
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

function playCard(i: number, withWeapon = false): void {
  const before = state;
  const rc = before.room[i];
  const next = interact(before, i, withWeapon);
  if (next === before) return;
  const id = rc.card.id;
  const el = cardEl(id);
  const role = roomRole(rc);
  const change = next.health - before.health;
  state = next;
  picking = null;

  let hit = 0; // when the animation lands: damage, healing and what follows wait for it
  if (el && fx.effectsOn()) {
    const [x, y] = fx.centre(el);
    if (role === "badGuy") {
      hit = next.status === "lost" ? devour(el) : strike(el, withWeapon ? before.weapon!.value : null, isBBEG(rc), fx.centre($("#hand")));
      after(hit, () => {
        fx.floatText(change ? String(change).replace("-", "−") : "No damage", change ? "hurt" : "gain", x, y);
        const match = withWeapon ? matchup(WEAPON_TYPES[before.weapon!.value], rc) : null;
        if (match) fx.floatText(match === "weak" ? "Weakness!" : "Resisted", match, x, y - 90);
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
        fx.floatText(change ? `+${change}` : "Already full", "heal", x, y);
        fx.pulse($("#hp"), "healed", 800);
      });
    } else {
      const old = document.querySelector<HTMLElement>("#hand .held");
      if (old) fx.toss(old);
      claim(el, $("#hand"));
      fx.floatText(art.WEAPON_NAMES[roomValue(rc)], "gain", x, y);
    }
  }
  if (hit) {
    heldHealth = before.health;
    after(hit, () => {
      heldHealth = null;
      renderHealth();
    });
  }
  if (el) {
    el.remove();
  }
  slots = slots.map((s) => (s === id ? null : s));

  if (next.rooms !== before.rooms) {
    // The one card left over follows you, unless it's a mimic, which shuffles back into the deck. A fused BBEG follows like any other card.
    const leftover = before.room.find((c) => c.card.id !== id);
    const kept = leftover && (leftover.card.kind !== "joker" || isFused(leftover.card)) ? leftover.card.id : null;
    const gone = leftover && !kept ? cardEl(leftover.card.id) : null;
    if (gone) fx.flyTo(gone, $("#pile"), 0, -300);
    lock(hit + 1150);
    after(hit + 320, () => {
      walk();
      announceRoom(!!leftover && isFused(leftover.card));
      dealRoom(kept);
    });
  } else lock(hit + 160);
  renderHud();
  if (state.status !== "playing") finish(hit + (isBBEG(rc) && next.status === "won" ? 1500 : 0));
}

function runAway(): void {
  if (!canFlee(state)) return;
  document.querySelectorAll<HTMLElement>("#cards .card").forEach((el, i) => fx.flyTo(el, $("#pile"), i * 60, i % 2 ? 180 : -180));
  document.querySelectorAll("#cards .card").forEach((el) => el.remove());
  state = flee(state);
  picking = null;
  lock(1050);
  fx.speedLines();
  walk(true);
  after(320, () => {
    announceRoom();
    dealRoom(null);
  });
  renderHud();
}

/** Run a step after a beat, or at once with effects off. Dropped if a new game starts first. */
let gameNo = 0;
function after(ms: number, step: () => void): void {
  const n = gameNo;
  if (!fx.effectsOn()) return step();
  setTimeout(() => n === gameNo && step(), ms);
}

function begin(seed: string): void {
  gameNo++;
  state = newGame(seed);
  picking = null;
  recorded = false;
  heldId = null;
  heldHealth = null;
  const url = new URL(location.href);
  url.searchParams.set("seed", seed);
  history.replaceState(null, "", url);
  document.body.classList.remove("won", "lost");
  if ($<HTMLDialogElement>("#end").open) $<HTMLDialogElement>("#end").close();
  walk(true);
  announceRoom();
  dealRoom(null);
  renderHud();
  lock(700);
}

// ---------------------------------------------------------------- endings

function finish(wait: number): void {
  const won = state.status === "won";
  document.body.classList.add(won ? "won" : "lost");
  after(wait + (won ? 700 : 800), () => {
    renderEnd();
    $<HTMLDialogElement>("#end").showModal();
    if (won) fx.treasureRain();
    if (won) fx.fireworks();
  });
}

function renderEnd(): void {
  const won = state.status === "won";
  const word = won ? "You escaped" : "You fell";
  const runs = loadRuns().filter((r) => r.seed === state.seed).sort(compareRuns).slice(0, 6);
  const dialog = $("#end");
  dialog.className = `end ${won ? "win" : "lose"}`;
  dialog.innerHTML = `<div class="rays"></div><div class="end-in">
    <h2 data-t="${word}">${word}</h2>
    ${state.slewBBEG ? `<div class="trophy">${bbeg()}<p>${won ? "And you defeated the BBEG!" : "You defeated the BBEG, but it only counts if you escape."}</p></div>` : ""}
    <p class="result">${won ? `Out in <b>${state.rooms}</b> rooms with <b>${state.health}</b> health left.` : `You made it to room <b>${state.rooms}</b>, with <b>${state.deck.length}</b> cards still in the deck.`}</p>
    ${recorded ? `<p class="saved">Run saved.</p>` : `<form id="save"><label for="name">Your name</label><input id="name" maxlength="20" required autocomplete="nickname" value="${escapeHtml(localStorage.getItem("stronghold-name") ?? "")}"/><button class="plain">Save run</button></form>`}
    ${runs.length ? `<ol class="board">${runs.map((r) => `<li><b>${escapeHtml(r.name)}</b><span>${isSlayer(r) ? "BBEG slayer, " : ""}${r.won ? `escaped in ${r.rooms} rooms` : `fell in room ${r.rooms}`}</span></li>`).join("")}</ol>` : ""}
    <div class="row"><button class="molten" data-act="retry"><span>Play this seed again</span></button><button class="plain" data-act="new">New stronghold</button><button class="plain" data-act="share">Copy challenge link</button></div>
    <p class="seed">Seed ${escapeHtml(state.seed)}</p></div>`;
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
  } else if (name === "cancel") {
    picking = null;
    renderHud();
  } else if (name === "flee") runAway();
  else if (name === "retry") begin(state.seed);
  else if (name === "new") begin(randomSeed());
  else if (name === "share") {
    const done = (msg: string) => (el.textContent = msg);
    navigator.clipboard ? navigator.clipboard.writeText(location.href).then(() => done("Link copied"), () => done("Copy the address bar")) : done("Copy the address bar");
  }
}

function chooseCard(id: string, viaKeyboard: boolean): void {
  const i = indexOf(id);
  if (i < 0 || state.status !== "playing") return;
  if (picking === id) picking = null;
  else if (needsChoice(i)) picking = id;
  else {
    playCard(i);
    if (viaKeyboard) focusNext();
    return;
  }
  renderHud();
  if (picking && viaKeyboard) $("#hand .held")?.focus();
}

function focusNext(): void {
  setTimeout(() => state.status === "playing" && document.querySelector<HTMLElement>("#cards .card")?.focus(), fx.effectsOn() ? 420 : 0);
}

document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
  // Mid-choice, a click anywhere but the two fight buttons lets go of the bad guy. Clicking another card only
  // unselects too, so a stray click never plays it.
  if (picking && e.detail > 0 && !el?.dataset.weapon) {
    act("cancel", document.body);
    if (el?.dataset.id) return;
  }
  if (!el || el.disabled) return;
  const viaKeyboard = e.detail === 0;
  const game = el.dataset.id || el.dataset.weapon || el.dataset.act === "flee";
  if (game && performance.now() < lockedUntil) return;
  if (el.dataset.id) chooseCard(el.dataset.id, viaKeyboard);
  else if (el.dataset.weapon && picking) {
    playCard(indexOf(picking), el.dataset.weapon === "held");
    if (viaKeyboard) focusNext();
  } else if (el.dataset.act) act(el.dataset.act, el);
});

document.addEventListener("keydown", (e) => {
  if (!started || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (document.querySelector("dialog[open]") || (e.target as HTMLElement).matches("input")) return;
  if (e.key === "Escape" && picking) return act("cancel", document.body);
  if (performance.now() < lockedUntil) return;
  if (/^[1-4]$/.test(e.key)) {
    const id = slots[Number(e.key) - 1];
    if (id) chooseCard(id, true);
  } else if (e.key.toLowerCase() === "f") runAway();
});

document.addEventListener("submit", (e) => {
  if ((e.target as HTMLElement).id !== "save") return;
  e.preventDefault();
  const name = $<HTMLInputElement>("#name").value.trim() || "Adventurer";
  localStorage.setItem("stronghold-name", name);
  saveRun({ name, seed: state.seed, won: state.status === "won", slewBBEG: state.slewBBEG, rooms: state.rooms, health: state.health, at: new Date().toISOString() });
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
