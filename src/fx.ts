// Decorative effects. Nothing here affects the game: every effect is a throwaway element,
// removed by a timer, so play never waits on an animation event.

const KEY = "dnd-effects";
const media = matchMedia("(prefers-reduced-motion: reduce)");

/** Effects are on unless the player (or their system's reduced-motion setting) turned them off. */
export function effectsOn(): boolean {
  const saved = localStorage.getItem(KEY);
  return saved ? saved === "on" : !media.matches;
}

export function applyEffects(on = effectsOn()): void {
  document.documentElement.classList.toggle("calm", !on);
}

export function toggleEffects(): boolean {
  const on = !effectsOn();
  localStorage.setItem(KEY, on ? "on" : "off");
  applyEffects(on);
  return on;
}

media.addEventListener("change", () => applyEffects());

const layer = () => document.querySelector<HTMLElement>("#fx")!;

function spawn(className: string, x: number, y: number, life: number, html = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.innerHTML = html;
  layer().append(el);
  setTimeout(() => el.remove(), life);
  return el;
}

export function centre(el: Element): [number, number] {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

/** Restart a CSS animation class on an element. */
export function pulse(el: Element | null, cls: string, ms: number): void {
  if (!el || !effectsOn()) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

export function floatText(text: string, kind: "hurt" | "heal" | "gain", x: number, y: number): void {
  if (effectsOn()) spawn(`float ${kind}`, x, y, 1300, text);
}

export function burst(x: number, y: number, kind: "ember" | "heal" | "steel" | "gold" | "hex", count = 18): void {
  if (!effectsOn()) return;
  for (let i = 0; i < count; i++) {
    const el = spawn(`spark ${kind}`, x, y, 1100);
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 60 + Math.random() * 150;
    el.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    el.style.setProperty("--dy", `${Math.sin(angle) * dist - 40}px`);
    el.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    el.style.setProperty("--z", String(0.5 + Math.random()));
  }
}

export function slash(x: number, y: number, bare: boolean): void {
  if (effectsOn()) spawn(bare ? "punch" : "slash", x, y, 500, bare ? "" : "<i></i><i></i>");
}

/** Two halves of a beaten card slide apart. */
export function splitCard(card: HTMLElement): void {
  if (!effectsOn()) return;
  const r = card.getBoundingClientRect();
  for (const half of ["a", "b"]) {
    const el = spawn(`halfcard ${half}`, r.left, r.top, 750);
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;
    const copy = card.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-id");
    copy.classList.remove("dealing");
    copy.tabIndex = -1;
    el.append(copy);
  }
}

/** The weapon you just replaced clatters to the floor. */
export function toss(arm: HTMLElement): void {
  if (!effectsOn()) return;
  const r = arm.getBoundingClientRect();
  const el = spawn("tossed", r.left, r.top, 800, arm.querySelector(".art")!.outerHTML);
  el.style.width = `${r.width}px`;
}

/** Send a copy of a card flying to another element (deck, weapon rack, health bar). */
export function flyTo(card: HTMLElement, target: Element, delay = 0, spin = 0): void {
  if (!effectsOn()) return;
  const r = card.getBoundingClientRect();
  const [tx, ty] = centre(target);
  const el = spawn("flycard", r.left, r.top, 650 + delay);
  el.style.width = `${r.width}px`;
  el.style.height = `${r.height}px`;
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-id");
  copy.classList.remove("dealing");
  copy.tabIndex = -1;
  el.append(copy);
  const dx = tx - r.left - r.width / 2;
  const dy = ty - r.top - r.height / 2;
  el.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 60}px) rotate(${spin / 2}deg) scale(.8)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg) scale(.15)`, opacity: 0 },
    ],
    { duration: 520, delay, easing: "cubic-bezier(.5,0,.3,1)", fill: "both" },
  );
}

/** Slide an element from where it was to where it is now. */
export function slideFrom(el: HTMLElement, from: DOMRect): void {
  if (!effectsOn()) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  el.animate(
    [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }],
    { duration: 520, easing: "cubic-bezier(.2,.9,.25,1.15)" },
  );
}

export function treasureRain(): void {
  if (!effectsOn()) return;
  for (let i = 0; i < 70; i++) {
    const el = spawn(`coin c${i % 4}`, Math.random() * innerWidth, -30, 6200);
    el.style.setProperty("--fall", `${2.4 + Math.random() * 2.6}s`);
    el.style.setProperty("--wait", `${Math.random() * 1.1}s`);
    el.style.setProperty("--sway", `${Math.random() * 160 - 80}px`);
  }
}
