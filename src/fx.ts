// Decorative effects. Nothing here affects the game: every effect is a throwaway element,
// removed by a timer, so play never waits on an animation event.

const KEY = "dnd-effects";
const media = matchMedia("(prefers-reduced-motion: reduce)");

// If the last visit ended in a crash (a phone running out of memory), come back with effects off so the game still
// loads. The flag is set while the page is on screen and cleared when it is left normally.
const ALIVE = "dnd-alive";
let crashed = sessionStorage.getItem(ALIVE) === "1";
const markAlive = () => (document.hidden ? sessionStorage.removeItem(ALIVE) : sessionStorage.setItem(ALIVE, "1"));
markAlive();
document.addEventListener("visibilitychange", markAlive);
addEventListener("pagehide", () => sessionStorage.removeItem(ALIVE));
addEventListener("pageshow", markAlive);

/** Effects are on unless the player (or their system's reduced-motion setting) turned them off. */
export function effectsOn(): boolean {
  if (crashed) return false;
  const saved = localStorage.getItem(KEY);
  return saved ? saved === "on" : !media.matches;
}

export function applyEffects(on = effectsOn()): void {
  document.documentElement.classList.toggle("calm", !on);
}

export function toggleEffects(): boolean {
  const on = !effectsOn();
  crashed = false;
  localStorage.setItem(KEY, on ? "on" : "off");
  applyEffects(on);
  return on;
}

media.addEventListener("change", () => applyEffects());

const layer = () => document.querySelector<HTMLElement>("#fx")!;

export function spawn(className: string, x: number, y: number, life: number, html = ""): HTMLElement {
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

export function floatText(text: string, kind: "hurt" | "heal" | "gain" | "weak" | "resists" | "ability", x: number, y: number): void {
  if (effectsOn()) spawn(`float ${kind}`, x, y, 1300, text);
}

export function burst(x: number, y: number, kind: "ember" | "heal" | "steel" | "gold" | "hex" | "wood" | "volt" | "ash" | "water", count = 18): void {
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

/** A bare copy of a card, for effects to throw around. */
export function copyCard(card: HTMLElement): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-id");
  copy.classList.remove("dealing", "selected");
  copy.style.visibility = "";
  copy.tabIndex = -1;
  return copy;
}

/** Dust kicked up along a line, such as under a landing card. */
export function dust(x: number, y: number, width: number, count = 8): void {
  if (!effectsOn()) return;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5;
    const el = spawn("puff", x + t * width, y, 800);
    el.style.setProperty("--dx", `${t * 90}px`);
    el.style.setProperty("--dy", `${-12 - Math.random() * 34}px`);
    el.style.setProperty("--z", String(0.6 + Math.random()));
  }
}

export function flash(kind: "white" | "red" | "storm"): void {
  if (effectsOn()) spawn(`flash ${kind}`, 0, 0, 500);
}

/** The whole screen cracks like glass around a point. */
export function crackScreen(x: number, y: number): void {
  if (!effectsOn()) return;
  const reach = Math.hypot(innerWidth, innerHeight) * 0.6;
  const spokes = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2 + Math.random() * 0.4;
    let d = `M${x} ${y}`;
    for (let k = 1; k <= 5; k++) {
      const b = a + (Math.random() - 0.5) * 0.35;
      d += ` L${(x + Math.cos(b) * reach * (k / 5) ** 1.4).toFixed(0)} ${(y + Math.sin(b) * reach * (k / 5) ** 1.4).toFixed(0)}`;
    }
    return `<path pathLength="1" d="${d}"/>`;
  }).join("");
  spawn("cracks", 0, 0, 1100, `<svg width="${innerWidth}" height="${innerHeight}">${spokes}</svg>`);
}

export function speedLines(): void {
  if (effectsOn()) spawn("speed", 0, 0, 750);
}

let lastEmber = 0;
/** The pointer drops sparks as it moves. */
export function trailPointer(): void {
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || e.timeStamp - lastEmber < 45 || !effectsOn()) return;
    lastEmber = e.timeStamp;
    const el = spawn("trail", e.clientX, e.clientY, 700);
    el.style.setProperty("--dx", `${Math.random() * 40 - 20}px`);
  });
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

export function fireworks(): void {
  if (!effectsOn()) return;
  const kinds = ["gold", "ember", "heal", "steel"] as const;
  for (let i = 0; i < 9; i++) setTimeout(() => burst(innerWidth * (0.1 + Math.random() * 0.8), innerHeight * (0.1 + Math.random() * 0.5), kinds[i % 4], 26), i * 380);
}
