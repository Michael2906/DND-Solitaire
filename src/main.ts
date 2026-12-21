import {
  type Card,
  type GameState,
  type RoomCard,
  canFlee,
  canUse,
  cardLabel,
  effective,
  isBBEG,
  flee,
  interact,
  interactionsNeeded,
  MAX_HEALTH,
  newGame,
  roomRole,
  roomValue,
} from "./game";
import { randomSeed } from "./rng";
import { compareRuns, isSlayer, loadRuns, saveRun } from "./scores";

const app = document.querySelector<HTMLDivElement>("#app")!;

// The seed lives in the URL (?seed=...) so friends can race the exact same stronghold.
const params = new URLSearchParams(location.search);
let state: GameState = newGame(params.get("seed") || randomSeed());
let picking: number | null = null; // room index of the bad guy we're choosing a weapon for
let recorded = false;
setSeedInUrl(state.seed);

function setSeedInUrl(seed: string) {
  const url = new URL(location.href);
  url.searchParams.set("seed", seed);
  history.replaceState(null, "", url);
}

function start(seed: string) {
  state = newGame(seed);
  picking = null;
  recorded = false;
  setSeedInUrl(seed);
  render();
}

const ROLE_NAME = { badGuy: "Bad guy", weapon: "Weapon", potion: "Potion" } as const;

function cardFace(card: Card | null): string {
  if (!card || card.kind === "joker") return `<span class="pip">🃏</span>`;
  return `<span class="corner">${card.rank}${card.suit}</span><span class="pip">${card.suit}</span><span class="corner br">${card.rank}${card.suit}</span>`;
}

function roomCardHtml(rc: RoomCard, i: number): string {
  const card = effective(rc);
  const role = roomRole(rc);
  const bbeg = isBBEG(rc);
  const mimic = rc.card.kind === "joker";
  const red = card?.kind === "suited" && (card.suit === "♥" || card.suit === "♦");
  const tag = bbeg ? (rc.fused ? "The BBEG · fused" : "The BBEG") : mimic ? `Mimic · ${role ? ROLE_NAME[role] : ""}` : role ? ROLE_NAME[role] : "";
  const v = roomValue(rc);
  const hint = role === "badGuy" ? `−${v} hp` : role === "potion" ? `+${v} hp` : role === "weapon" ? `power ${v}` : "nothing";
  return `<button class="card ${red ? "red" : "black"} ${role ?? ""} ${mimic ? "mimic" : ""} ${bbeg ? "bbeg" : ""} ${picking === i ? "selected" : ""}" data-room="${i}">
    ${bbeg ? `<span class="corner">${v}</span><span class="pip">👹</span><span class="corner br">${v}</span>` : cardFace(card)}
    <span class="tag">${tag}</span>
    <span class="hint">${hint}</span>
  </button>`;
}

function weaponPicker(): string {
  if (picking === null) return "";
  const rc = state.room[picking];
  const v = roomValue(rc);
  const opts = state.weapons
    .map((w, i) => {
      const ok = canUse(w, v);
      const dmg = Math.max(0, v - w.value);
      return `<button class="choice" data-weapon="${i}" ${ok ? "" : "disabled"}>${w.label} <small>${ok ? `take ${dmg}` : `only vs &lt; ${w.lastFought}`}</small></button>`;
    })
    .join("");
  return `<div class="picker">
    <span>Fight ${isBBEG(rc) ? "the BBEG" : rc.card.kind === "joker" ? "the mimic" : cardLabel(rc.card)} (${v}) with…</span>
    <button class="choice" data-weapon="bare">Bare hands <small>take ${v}</small></button>
    ${opts}
    <button class="choice ghost" data-cancel>Cancel</button>
  </div>`;
}

function inventoryHtml(): string {
  if (!state.weapons.length) return `<p class="muted">No weapons yet.</p>`;
  return state.weapons
    .map(
      (w) => `<div class="weapon">
        <b>${w.label}</b><span>power ${w.value}</span>
        <span class="${w.lastFought === null ? "fresh" : "worn"}">${w.lastFought === null ? "fresh" : `only vs &lt; ${w.lastFought}`}</span>
      </div>`,
    )
    .join("");
}

function scoreboardHtml(): string {
  const runs = loadRuns().filter((r) => r.seed === state.seed).sort(compareRuns).slice(0, 8);
  if (!runs.length) return `<p class="muted">No runs on this seed yet.</p>`;
  return `<ol class="board">${runs
    .map((r) => `<li><b>${escapeHtml(r.name)}</b> ${isSlayer(r) ? "👹 slew the BBEG, " : ""}${r.won ? `escaped in ${r.rooms} rooms` : `fell in room ${r.rooms}`}</li>`)
    .join("")}</ol>`;
}

function endHtml(): string {
  if (state.status === "playing") return "";
  const won = state.status === "won";
  return `<div class="overlay"><div class="panel">
    <h2>${won ? "You escaped!" : "You fell."}</h2>
    ${
      state.slewBBEG
        ? won
          ? `<p class="slayer">👹 You defeated the BBEG!</p>`
          : `<p class="muted">You defeated the BBEG, but it only counts if you escape.</p>`
        : ""
    }
    <p>${won ? `Out of the stronghold in <b>${state.rooms}</b> rooms with ${state.health} health.` : `You made it to room <b>${state.rooms}</b>.`}</p>
    ${
      recorded
        ? `<p class="muted">Run saved.</p>`
        : `<form id="save"><input id="name" placeholder="Your name" maxlength="20" required value="${escapeHtml(localStorage.getItem("stronghold-name") ?? "")}" /><button>Save run</button></form>`
    }
    <h3>Seed “${escapeHtml(state.seed)}”</h3>
    ${scoreboardHtml()}
    <div class="row">
      <button id="share">Copy challenge link</button>
      <button id="retry">Retry this seed</button>
      <button id="fresh">New stronghold</button>
    </div>
  </div></div>`;
}

function render() {
  const need = interactionsNeeded(state);
  const hpPct = (state.health / MAX_HEALTH) * 100;
  app.innerHTML = `
    <header>
      <h1>Stronghold Escape</h1>
      <div class="stats">
        <span>Room <b>${state.rooms}</b></span>
        <span>Deck <b>${state.deck.length}</b></span>
        <span class="seed">Seed <b>${escapeHtml(state.seed)}</b></span>
      </div>
    </header>
    <div class="hp"><div class="bar" style="width:${hpPct}%"></div><span>${state.health} / ${MAX_HEALTH} health</span></div>
    <section class="room">
      <p class="prompt">Deal with <b>${need - state.interactions}</b> more card${need - state.interactions === 1 ? "" : "s"}${
        state.deck.length === 0 ? " — last room, clear them all!" : ""
      }</p>
      <div class="cards">${state.room.map(roomCardHtml).join("")}</div>
      ${weaponPicker()}
      <button id="flee" ${canFlee(state) ? "" : "disabled"} title="${
        state.fledLastRoom ? "Too exhausted — you fled last room" : state.interactions > 0 ? "You've already started this room" : ""
      }">Flee</button>
    </section>
    <div class="lower">
      <section><h2>Weapons</h2>${inventoryHtml()}</section>
      <section><h2>Log</h2><ul class="log">${state.log
        .slice(-8)
        .reverse()
        .map((l) => `<li>${escapeHtml(l)}</li>`)
        .join("")}</ul></section>
    </div>
    <footer><button id="newgame" class="ghost">New stronghold</button></footer>
    ${endHtml()}`;
}

app.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest("button");
  if (!el || el.disabled) return;
  if (el.dataset.room !== undefined) {
    const i = Number(el.dataset.room);
    const role = roomRole(state.room[i]);
    // Bad guys need a choice only if you own a weapon that can be used on them.
    if (role === "badGuy" && state.weapons.some((w) => canUse(w, roomValue(state.room[i])))) picking = i;
    else {
      state = interact(state, i);
      picking = null;
    }
  } else if (el.dataset.weapon !== undefined && picking !== null) {
    state = interact(state, picking, el.dataset.weapon === "bare" ? undefined : Number(el.dataset.weapon));
    picking = null;
  } else if (el.dataset.cancel !== undefined) picking = null;
  else if (el.id === "flee") {
    state = flee(state);
    picking = null;
  } else if (el.id === "retry") start(state.seed);
  else if (el.id === "fresh" || el.id === "newgame") start(randomSeed());
  else if (el.id === "share") {
    navigator.clipboard?.writeText(location.href);
    el.textContent = "Link copied!";
    return;
  } else return;
  render();
});

app.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = (document.querySelector<HTMLInputElement>("#name")!.value || "Adventurer").trim();
  localStorage.setItem("stronghold-name", name);
  saveRun({ name, seed: state.seed, won: state.status === "won", slewBBEG: state.slewBBEG, rooms: state.rooms, health: state.health, at: new Date().toISOString() });
  recorded = true;
  render();
});

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

render();
