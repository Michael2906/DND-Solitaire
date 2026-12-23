// Tools for building attack animations: something to hit, and ways to aim and move a weapon.
import { centre, copyCard, spawn } from "./fx";

export type Frames = Keyframe[];
export const OUT = "cubic-bezier(.15,.8,.3,1)";
export const IN = "cubic-bezier(.6,0,.9,.4)";

/** An element centred on a point, animated once, then gone. */
export function show(cls: string, html: string, x: number, y: number, size: number, frames: Frames, duration: number, delay = 0, easing = OUT): HTMLElement {
  const el = spawn(cls, x - size / 2, y - size / 2, duration + delay + 40, html);
  el.style.width = el.style.height = `${size}px`;
  el.animate(frames, { duration, delay, easing, fill: "both" });
  return el;
}

export const later = (ms: number, step: () => void) => setTimeout(step, ms);

/** The scene of the crime: a copy of the card that can be hit, moved and cut up. */
export class Victim {
  r: DOMRect;
  x: number;
  y: number;
  el: HTMLElement;
  constructor(private card: HTMLElement) {
    this.r = card.getBoundingClientRect();
    [this.x, this.y] = centre(card);
    this.el = this.stage("victim", 2600);
  }
  private stage(cls: string, life: number): HTMLElement {
    const el = spawn(cls, this.r.left, this.r.top, life);
    el.style.width = `${this.r.width}px`;
    el.style.height = `${this.r.height}px`;
    el.append(copyCard(this.card));
    return el;
  }
  flinch(delay: number, dx: number, dy = 0): void {
    this.el.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) rotate(${dx / 4}deg)` }, { transform: "none" }], { duration: 110, delay });
  }
  /** Something left sticking in, or carved into, the card (position in % of the card). */
  mark(cls: string, left: number, top: number, angle: number): void {
    const m = document.createElement("i");
    m.className = cls;
    m.style.cssText = `left:${left}%;top:${top}%;rotate:${angle}deg`;
    this.el.append(m);
  }
  end(frames: Frames, duration: number, easing = IN, delay = 0): void {
    this.el.animate(frames, { duration, easing, delay, fill: "forwards" }).onfinish = () => this.el.remove();
  }
  /** Cut into pieces, each a polygon that flies off its own way. */
  cut(pieces: [polygon: string, dx: number, dy: number, turn: number][], cls = ""): void {
    for (const [polygon, dx, dy, turn] of pieces) {
      const el = this.stage(`piece ${cls}`, 1000);
      el.style.clipPath = `polygon(${polygon})`;
      el.animate(
        [{ transform: "none", opacity: 1 }, { transform: `translate(${dx * 0.3}px, ${Math.min(0, dy * 0.2) - 14}px) rotate(${turn * 0.2}deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg)`, opacity: 0 }],
        { duration: 900, easing: "cubic-bezier(.35,0,.8,.6)", fill: "both" },
      );
    }
    this.el.remove();
  }
  /** Cut into pieces that each follow their own motion. */
  split(pieces: [polygon: string, frames: Frames][], duration: number): void {
    for (const [polygon, frames] of pieces) {
      const el = this.stage("piece", duration + 50);
      el.style.clipPath = `polygon(${polygon})`;
      el.animate(frames, { duration, fill: "both" });
    }
    this.el.remove();
  }
  /** The monster's ghost drifts off, unimpressed. */
  soul(): void {
    const picture = this.card.querySelector(".face > .art");
    if (picture) show("soul", picture.outerHTML, this.x, this.y - 10, this.r.width * 0.8, [{ transform: "scale(.6)", opacity: 0 }, { transform: "translate(18px,-60px)", opacity: 0.75, offset: 0.3 }, { transform: "translate(-18px,-150px) scale(1.05)", opacity: 0.5, offset: 0.7 }, { transform: "translate(10px,-250px) scale(1.2)", opacity: 0 }], 1500, 120, "linear");
  }
}

export const at = (dx: number, dy: number, turn: number, scale = 1) => `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${scale})`;

// Weapons are aimed by the part that does the hitting. These are points on the 120 x 120 drawings.
export type Point = [number, number];
export const DAGGER_TIP: Point = [60, 18];
export const SPEAR_TIP: Point = [60, 0];
export const AXE_EDGE: Point = [98, 42];
export const SWORD_TIP: Point = [60, 2];
export const HANDLE_END: Point = [60, 112];
export const KNUCKLES: Point = [62, 32];
export const ORB: Point = [60, 20];

/** Transform that puts one point of a drawing exactly at (x, y) from the card's centre, at any turn and scale. */
export function pose(size: number, [px, py]: Point, x: number, y: number, turn: number, scale = 1): string {
  const a = (turn * Math.PI) / 180;
  const ox = ((px - 60) / 120) * size * scale;
  const oy = ((py - 60) / 120) * size * scale;
  return at(x - (ox * Math.cos(a) - oy * Math.sin(a)), y - (ox * Math.sin(a) + oy * Math.cos(a)), turn, scale);
}

/** Work out a motion frame by frame, so contact points stay true the whole way. `step` gets the time in ms. */
export const film = (duration: number, step: (ms: number) => Keyframe): Frames => {
  const n = Math.ceil(duration / 8);
  return Array.from({ length: n + 1 }, (_, i) => ({ ...step((i / n) * duration), offset: i / n }));
};
/** How far through the stretch from a to b, 0 to 1. */
export const part = (ms: number, a: number, b: number) => Math.min(1, Math.max(0, (ms - a) / (b - a)));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const slowIn = (t: number) => t * t * t;
export const slowOut = (t: number) => 1 - (1 - t) ** 3;

export type Attack = (v: Victim, from: [number, number]) => number;
