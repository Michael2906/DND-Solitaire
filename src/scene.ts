// The stronghold itself: a corridor of stone arches, torches, embers, and the BBEG watching from the end.
import { effectsOn, pulse } from "./fx";

const LAYERS = 7;
const STEP = 0.7; // each arch is this much smaller than the one in front of it

function archShapes(): string {
  // One stone ring; scaled copies of it make the corridor. It only reaches far enough to fill the arch in front:
  // anything bigger costs phones a huge amount of graphics memory.
  const stones = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI - (i / 13) * Math.PI;
    const p = (rad: number, ang: number) => `${(500 + Math.cos(ang) * rad).toFixed(1)} ${(340 - Math.sin(ang) * rad * 0.9).toFixed(1)}`;
    const b = a - Math.PI / 13 + 0.02;
    return `<path d="M${p(330, a)} L${p(400, a)} L${p(400, b)} L${p(330, b)}Z"/>`;
  }).join("");
  const blocks = [0, 1, 2, 3, 4].map((i) => `<path d="M100 ${345 + i * 72} h70 v66 h-70Z M830 ${345 + i * 72} h70 v66 h-70Z"/>`).join("");
  return `<path class="ring" fill-rule="evenodd" d="M-80 -160 H1080 V920 H-80Z M170 700 V340 A330 297 0 0 1 830 340 V700Z"/>
    <g class="stones">${stones}${blocks}</g><path class="flag" d="M170 700 H830 L900 790 H100Z"/>`;
}

export function buildScene(): void {
  const scene = document.querySelector<HTMLElement>("#scene")!;
  const arches = Array.from({ length: LAYERS }, (_, k) => {
    const i = LAYERS - 1 - k; // far ones first, so near ones paint on top
    return `<g class="arch" style="--s:${(STEP ** (i - 1)).toFixed(4)};--s1:${(STEP ** (i - 2)).toFixed(4)};--d:${i};--d1:${i - 1}">${archShapes()}</g>`;
  }).join("");
  const embers = Array.from({ length: innerWidth < 700 ? 12 : 26 }, () => {
    const r = Math.random;
    return `<i style="left:${(r() * 100).toFixed(1)}%;--t:${(6 + r() * 9).toFixed(1)}s;--w:${(-r() * 15).toFixed(1)}s;--x:${(r() * 160 - 80).toFixed(0)}px;--z:${(0.4 + r()).toFixed(2)}"></i>`;
  }).join("");
  const torch = (side: string) => `<div class="torch ${side}"><div class="glow"></div><div class="flame"><i></i><i></i><i></i></div><div class="bracket"></div></div>`;
  scene.innerHTML = `<div class="tunnel"><div class="lurker"><div class="eyes"><b><i></i></b><b><i></i></b></div></div><svg class="corridor" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid slice">${arches}</svg></div>
    ${torch("left")}${torch("right")}<div class="fog"></div><div class="fog two"></div><div class="embers">${embers}</div><div class="shade"></div>`;

  // Everything with a pupil follows the mouse. Not touch: it would redraw the whole corridor on every swipe.
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const root = document.documentElement.style;
    root.setProperty("--px", ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
    root.setProperty("--py", ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
  });
}

/** Take a step down the corridor. */
export function walk(rush = false): void {
  if (effectsOn()) pulse(document.querySelector("#scene"), rush ? "rush" : "walk", rush ? 700 : 950);
}

/** 0 = just woke up, 1 = the deck is empty. The BBEG gets closer. */
export function setDepth(depth: number): void {
  document.documentElement.style.setProperty("--depth", depth.toFixed(3));
}
