// The home screen and the sheets it opens. Only builds HTML: main.ts handles the clicks.
import * as art from "./art";
import type { PackId } from "./game";
import { PACKS } from "./packs";
import { compareRuns, isSlayer, loadRuns, type Run } from "./scores";

export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
export const packOf = (r: Run): PackId => r.pack ?? "castle";
export const playerName = (): string => localStorage.getItem("stronghold-name") ?? "";

const ICONS = {
  store: `<path d="M16 40 H84 V90 H16Z" fill="#7a4424"/><path d="M26 52 H54 V74 H26Z" fill="#ffc64a"/><path d="M62 52 H76 V90 H62Z" fill="#3a1c0a"/><path d="M14 12 H86 L95 38 H5Z" fill="#efe5cb"/><path d="M28 12 H43 L41 38 H23Z M57 12 H72 L77 38 H59Z" fill="#c9302c"/><path d="M5 38 q9 14 18 0 q9 14 18 0 q9 14 18 0 q9 14 18 0 q9 14 18 0" fill="#efe5cb"/>`,
  board: `<path d="M27 20 H10 Q10 46 34 50 M73 20 H90 Q90 46 66 50" fill="none" stroke-width="6"/><path d="M26 10 H74 Q76 56 50 60 Q24 56 26 10Z" fill="#ffc64a"/><path d="M45 58 H55 V76 H45Z" fill="#c98a1f"/><path d="M30 76 H70 L74 90 H26Z" fill="#a8683a"/><path d="M50 20 l5 9 l10 2 l-7 7 l1 10 l-9 -5 l-9 5 l1 -10 l-7 -7 l10 -2Z" fill="#fff3c4" stroke-width="2.5"/>`,
  settings: `<path d="M43 6 H57 L60 19 L69 23 L81 16 L89 28 L80 38 L82 47 L94 52 L91 66 L78 67 L73 76 L78 88 L66 95 L56 85 H46 L36 95 L23 88 L28 76 L22 67 L9 66 L6 52 L18 47 L20 38 L11 28 L19 16 L31 23 L40 19Z" fill="#8fa3a8"/><circle cx="50" cy="51" r="16" fill="#26383b"/>`,
  rules: `<path d="M50 24 Q30 10 8 18 V80 Q30 72 50 86 Q70 72 92 80 V18 Q70 10 50 24Z" fill="#efe5cb"/><path d="M50 24 V86" fill="none"/><path d="M18 34 Q30 30 40 36 M18 48 Q30 44 40 50 M18 62 Q30 58 40 64 M60 36 Q70 30 82 34 M60 50 Q70 44 82 48 M60 64 Q70 58 82 62" fill="none" stroke="#a5170c" stroke-width="4"/>`,
};
const sign = (name: keyof typeof ICONS, label: string) => `<button class="sign" data-act="${name}"><svg viewBox="0 0 100 100" aria-hidden="true">${ICONS[name]}</svg><b>${label}</b></button>`;

export const homeHtml = (): string => `
  <div class="title" id="title">
    <div class="gate left"></div><div class="gate right"></div>
    <div class="title-in">
      <div class="d20-stage" aria-hidden="true"><div class="d20-solid">${art.d20Solid(118)}</div></div>
      <p class="logo" aria-hidden="true">${[..."Stronghold"].map((ch, i) => `<span data-ch="${ch}" style="--i:${i}">${ch}</span>`).join("")}</p>
      <div class="start" id="start"></div>
      <nav class="signs" aria-label="Home">${sign("store", "Store")}${sign("board", "Leaderboard")}${sign("settings", "Settings")}${sign("rules", "How to play")}</nav>
    </div>
  </div>`;

const done = `<form method="dialog"><button class="plain">Done</button></form>`;
const faces = (id: PackId) => `<span class="faces">${art.monster("♠", "7", id)}${art.bbeg(id)}${art.monster("♣", "K", id)}</span>`;

export const sheetsHtml = `
  <dialog id="packs" class="sheet"></dialog>
  <dialog id="store" class="sheet wide"></dialog>
  <dialog id="board" class="sheet"></dialog>
  <dialog id="settings" class="sheet"></dialog>`;

/** Choosing where to play. One tap on a stronghold starts it. */
export const packsHtml = (inGame: boolean): string => `<h2>Which stronghold?</h2>
  ${inGame ? `<p class="caution">Starting a new game ends the one you're in.</p>` : ""}
  <div class="packs">${Object.values(PACKS).map((p) => `<button class="pack" data-pack="${p.id}">${faces(p.id)}<b>${p.name}</b><small>${p.blurb}</small></button>`).join("")}</div>
  <p class="field"><label for="seed">Friend's seed</label><input id="seed" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Leave empty for a new one"/></p>
  <form method="dialog"><button class="plain">Never mind</button></form>`;

export const storeHtml = (): string => `<h2>Store</h2>
  <ul class="shelf">${Object.values(PACKS).map((p) => `<li class="ware" data-look="${p.id}">
    <div class="line-up" aria-hidden="true">${art.monster("♠", "9", p.id)}${art.monster("♣", "J", p.id)}${art.bbeg(p.id)}${art.monster("♠", "Q", p.id)}${art.weapon(6, p.id)}</div>
    <div class="about"><h3>${p.name}</h3><p>${p.blurb}</p><p class="holds">26 monsters, 9 weapons, 35 abilities</p></div>
    <div class="buy"><span>Free</span><button class="plain" data-pack="${p.id}">Play</button></div></li>`).join("")}
    <li class="ware empty"><p>More strongholds are on the way.</p></li></ul>${done}`;

export function boardHtml(pack: PackId): string {
  const runs = loadRuns().filter((r) => packOf(r) === pack).sort(compareRuns);
  const escapes = runs.filter((r) => r.won);
  return `<h2>Leaderboard</h2>
    <div class="tabs" role="group" aria-label="Which stronghold?">${Object.values(PACKS).map((p) => `<button data-board="${p.id}" aria-pressed="${p.id === pack}">${p.name}</button>`).join("")}</div>
    ${runs.length ? `<dl class="tally"><div><dt>Runs</dt><dd>${runs.length}</dd></div><div><dt>Escapes</dt><dd>${escapes.length}</dd></div><div><dt>BBEGs slain</dt><dd>${runs.filter(isSlayer).length}</dd></div><div><dt>Fewest rooms</dt><dd>${escapes.length ? Math.min(...escapes.map((r) => r.rooms)) : "–"}</dd></div></dl>
    <ol class="ranks">${runs.slice(0, 20).map((r) => `<li class="${isSlayer(r) ? "slayer" : r.won ? "out" : ""}"><div><b>${escapeHtml(r.name)}</b><span>${isSlayer(r) ? "Slew the BBEG, out in" : r.won ? "Escaped in" : "Fell in room"} ${r.rooms}${r.won ? " rooms" : ""}</span><small>${escapeHtml(r.seed)}</small></div><button class="plain" data-pack="${pack}" data-seed="${escapeHtml(r.seed)}" aria-label="Play ${escapeHtml(r.name)}'s seed">Play seed</button></li>`).join("")}</ol>`
      : `<p class="nothing">No runs here yet. Finish a game and save it with your name.</p>`}
    <p class="note">These are the runs saved on this device.</p>${done}`;
}

export function settingsHtml(effects: boolean): string {
  const n = loadRuns().length;
  return `<h2>Settings</h2>
    <div class="setting"><div><b id="fxlabel">Effects</b><p>Attack animations, screen shake and moving scenery. Turn this off if the game feels slow.</p></div><button class="switch" role="switch" data-act="effects" aria-checked="${effects}" aria-labelledby="fxlabel"><i></i></button></div>
    <div class="setting"><div><label for="myname"><b>Your name</b></label><p>Filled in for you when you save a run.</p></div><input id="myname" maxlength="20" autocomplete="nickname" value="${escapeHtml(playerName())}"/></div>
    <div class="setting"><div><b>Leaderboard</b><p>${n ? `${n} ${n === 1 ? "run" : "runs"} saved on this device.` : "No runs saved on this device."}</p></div><button class="plain" data-act="clear" ${n ? "" : "disabled"}>Clear runs</button></div>${done}`;
}
