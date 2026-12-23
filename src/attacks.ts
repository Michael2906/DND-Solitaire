// One attack per weapon. Each plays over a copy of the card and returns how long until the blow
// lands, so the game can show the damage at the right moment. Purely for show.
import * as art from "./art";
import { burst, centre, copyCard, crackScreen, dust, flash, pulse, spawn } from "./fx";

type Frames = Keyframe[];
const OUT = "cubic-bezier(.15,.8,.3,1)";
const IN = "cubic-bezier(.6,0,.9,.4)";

/** An element centred on a point, animated once, then gone. */
function show(cls: string, html: string, x: number, y: number, size: number, frames: Frames, duration: number, delay = 0, easing = OUT): HTMLElement {
  const el = spawn(cls, x - size / 2, y - size / 2, duration + delay + 40, html);
  el.style.width = el.style.height = `${size}px`;
  el.animate(frames, { duration, delay, easing, fill: "both" });
  return el;
}

const later = (ms: number, step: () => void) => setTimeout(step, ms);

/** The scene of the crime: a copy of the card that can be hit, moved and cut up. */
class Victim {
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

const at = (dx: number, dy: number, turn: number, scale = 1) => `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${scale})`;

// Weapons are aimed by the part that does the hitting. These are points on the 120 x 120 drawings.
type Point = [number, number];
const DAGGER_TIP: Point = [60, 18];
const SPEAR_TIP: Point = [60, 0];
const AXE_EDGE: Point = [98, 42];
const SWORD_TIP: Point = [60, 2];
const HANDLE_END: Point = [60, 112];
const KNUCKLES: Point = [62, 32];
const ORB: Point = [60, 20];

/** Transform that puts one point of a drawing exactly at (x, y) from the card's centre, at any turn and scale. */
function pose(size: number, [px, py]: Point, x: number, y: number, turn: number, scale = 1): string {
  const a = (turn * Math.PI) / 180;
  const ox = ((px - 60) / 120) * size * scale;
  const oy = ((py - 60) / 120) * size * scale;
  return at(x - (ox * Math.cos(a) - oy * Math.sin(a)), y - (ox * Math.sin(a) + oy * Math.cos(a)), turn, scale);
}

/** Work out a motion frame by frame, so contact points stay true the whole way. `step` gets the time in ms. */
const film = (duration: number, step: (ms: number) => Keyframe): Frames => {
  const n = Math.ceil(duration / 8);
  return Array.from({ length: n + 1 }, (_, i) => ({ ...step((i / n) * duration), offset: i / n }));
};
/** How far through the stretch from a to b, 0 to 1. */
const part = (ms: number, a: number, b: number) => Math.min(1, Math.max(0, (ms - a) / (b - a)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const slowIn = (t: number) => t * t * t;
const slowOut = (t: number) => 1 - (1 - t) ** 3;

type Attack = (v: Victim, from: [number, number]) => number;

const ATTACKS: Record<number, Attack> = {
  // Dagger: three quick stabs from alternating sides. The blade sinks in; then the card topples over backwards.
  2: (v) => {
    const w = v.r.width;
    const size = w * 0.95;
    [[1, -0.2], [-1, 0], [1, 0.16]].forEach(([side, h], i) => {
      const delay = i * 140;
      const y = h * v.r.height;
      const wound = side * w * 0.05;
      const sunk = (ms: number) => part(ms, 95, 125) * (1 - part(ms, 165, 200));
      const el = show("strike", art.weapon(2), v.x, v.y, size, film(260, (ms) => {
        const away = ms < 130 ? 1 - slowIn(part(ms, 0, 100)) : slowIn(part(ms, 165, 260));
        return { transform: pose(size, DAGGER_TIP, wound + side * (w * away - size * 0.16 * sunk(ms)), y, side * -90), opacity: Math.min(1, part(ms, 0, 40), 1 - part(ms, 220, 260)) };
      }), 260, delay, "linear");
      el.firstElementChild!.animate(film(260, (ms) => ({ clipPath: `inset(${sunk(ms) * 31}% 0 0 0)` })), { duration: 260, delay, fill: "both" });
      v.flinch(delay + 100, -side * 16);
      later(delay + 100, () => {
        v.mark("stab", 50 + side * 5, 50 + h * 100, 0);
        burst(v.x + wound, v.y + y, "ember", 7);
      });
    });
    later(520, () => v.end([{ transform: "perspective(700px)" }, { transform: `perspective(700px) translateY(${v.r.height * 0.45}px) rotateX(-88deg)`, opacity: 0.2 }], 420));
    return 385;
  },
  // Whip: cracks out from your hand, coils round the card, squeezes, and reels it in past you.
  3: (v, [hx, hy]) => {
    const side = v.x < innerWidth / 2 ? 1 : -1;
    const d = `M${hx} ${hy} C${hx + side * 260} ${hy - 160}, ${v.x + side * v.r.width * 1.3} ${v.y - 40}, ${v.x} ${v.y + v.r.height * 0.06}`;
    const svg = spawn("lash", 0, 0, 1000, `<svg width="${innerWidth}" height="${innerHeight}"><path pathLength="1" d="${d}"/><path class="hot" pathLength="1" d="${d}"/></svg>`);
    const paths = [...svg.querySelectorAll("path")];
    const reach = (ms: number) => (ms < 400 ? slowOut(part(ms, 0, 200)) : 1 - slowIn(part(ms, 420, 780)));
    for (const p of paths) p.animate(film(800, (ms) => ({ strokeDasharray: `${reach(ms)} 2`, opacity: reach(ms) > 0.01 ? 1 : 0 })), { duration: 800, fill: "both" });
    later(200, () => {
      show("starburst", "", v.x, v.y, v.r.width * 1.5, [{ transform: "scale(.1)" }, { transform: "scale(1) rotate(25deg)", opacity: 1, offset: 0.4 }, { transform: "scale(1.2)", opacity: 0 }], 260);
      [38, 50, 62].forEach((top, i) => later(i * 35, () => v.mark("coil", -4, top - 13, i % 2 ? 4 : -4)));
      v.el.animate([{ transform: "none" }, { transform: "scale(.8, 1.08)", offset: 0.6 }, { transform: "scale(.86, 1.04)" }], { duration: 220, fill: "forwards" });
    });
    later(420, () => {
      const length = paths[0].getTotalLength();
      v.end(film(560, (ms) => {
        const p = paths[0].getPointAtLength(length * reach(ms + 420));
        const past = slowIn(part(ms, 330, 560)) * innerHeight * 0.6;
        return { transform: `translate(${p.x - v.x}px, ${p.y - v.y + past}px) rotate(${-side * 620 * slowIn(part(ms, 0, 560))}deg) scale(${mix(0.86, 0.6, part(ms, 0, 360))}, ${mix(1.04, 0.6, part(ms, 0, 360))})` };
      }), 560, "linear");
    });
    return 250;
  },
  // Spear: thrown from your hand into the middle of the card, then both sail off down the corridor.
  4: (v, [hx, hy]) => {
    const size = v.r.width * 1.7;
    const turn = (Math.atan2(v.x - hx, hy - v.y) * 180) / Math.PI + (v.x < innerWidth / 2 ? -14 : 14);
    const a = (turn * Math.PI) / 180;
    const back = (far: number): [number, number] => [-Math.sin(a) * far, Math.cos(a) * far];
    const y = -v.r.height * 0.06;
    show("strike", art.weapon(4), v.x, v.y, size, film(220, (ms) => {
      const t = slowIn(part(ms, 0, 220)) * 0.5 + part(ms, 0, 220) * 0.5;
      const [bx, by] = back(innerHeight * 0.75 * (1 - t));
      return { transform: pose(size, SPEAR_TIP, bx, y + by, turn, mix(2.2, 1, t)) };
    }), 220, 0, "linear");
    later(220, () => {
      const [ix, iy] = back(-size * 0.17);
      const stuck = document.createElement("div");
      stuck.className = "strike lodged";
      stuck.innerHTML = art.weapon(4);
      stuck.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px`;
      (stuck.firstElementChild as HTMLElement).style.clipPath = "inset(17% 0 -10% 0)";
      v.mark("stab big", 50, 44, 0);
      v.el.append(stuck);
      stuck.animate([-5, 4, -3, 2, 0].map((shake) => ({ transform: pose(size, SPEAR_TIP, ix, y + iy, turn + shake) })), { duration: 260, fill: "both" });
      burst(v.x, v.y + y, "steel", 18);
      const dx = innerWidth / 2 - v.x;
      const dy = innerHeight * 0.47 - v.y;
      v.end(film(900, (ms) => {
        const knock = Math.sin(part(ms, 0, 200) * Math.PI) * 0.08;
        const t = slowIn(part(ms, 220, 900));
        return { transform: `translate(${dx * t}px, ${dy * t}px) rotate(${t * 300}deg) scale(${mix(1 - knock, 0.02, 1 - (1 - t) ** 2)})` };
      }), 900, "linear");
      later(870, () => show("twinkle", "", innerWidth / 2, innerHeight * 0.47, 80, [{ transform: "scale(0)" }, { transform: "scale(1) rotate(90deg)", offset: 0.4 }, { transform: "scale(0) rotate(180deg)" }], 420));
    });
    return 220;
  },
  // Axe: tumbles up over the card, then the edge bites the top and splits it like firewood.
  5: (v, [hx, hy]) => {
    const size = v.r.width * 1.5;
    const H = v.r.height;
    const land = 430;
    const m = v.x < innerWidth / 2 ? 1 : -1; // which side the handle sticks out
    const edge: Point = AXE_EDGE;
    const flip = (t: string) => (m === 1 ? `scaleX(-1) ${t}` : t);
    show("strike", art.weapon(5), v.x, v.y, size, film(950, (ms) => {
      const fly = slowOut(part(ms, 0, 290));
      const drop = slowIn(part(ms, 330, land));
      const through = part(ms, land, land + 90);
      const x = mix((hx - v.x) * -m, 0, fly);
      const y = ms < 330 ? mix(hy - v.y, -H * 0.78, fly) : ms < land ? mix(-H * 0.78, -H / 2, drop) : mix(-H / 2, H * 0.46, through);
      const turn = mix(-990, 80, fly) + 10 * drop;
      return { transform: flip(pose(size, edge, x, y, turn, mix(0.4, 1, fly))), opacity: 1 - part(ms, 820, 950) };
    }), 950, 0, "linear");
    later(land, () => {
      const jag = "50% -20%, 48% 20%, 52% 45%, 48% 75%, 50% 120%";
      const half = (d: number): Frames => film(900, (ms) => {
        const open = d * (16 * part(ms, 0, 90) + 74 * slowIn(part(ms, 260, 700)));
        return { transform: `translate(${d * 60 * part(ms, 260, 700)}px, ${40 * slowIn(part(ms, 300, 800))}px) rotate(${open}deg)`, transformOrigin: "50% 100%", opacity: 1 - part(ms, 620, 900) };
      });
      v.split([[`-20% -20%, ${jag}, -20% 120%`, half(-1)], [`120% -20%, ${jag}, 120% 120%`, half(1)]], 900);
      burst(v.x, v.r.top, "wood", 16);
      pulse(document.body, "jolt", 420);
      later(90, () => {
        burst(v.x, v.r.bottom, "wood", 14);
        dust(v.x, v.r.bottom, v.r.width * 1.3, 10);
      });
    });
    return land;
  },
  // Bow: draw, then a volley. The card ends up a pincushion and keels over.
  6: (v, [hx, hy]) => {
    const by = hy - 30;
    const angle = (Math.atan2(v.y - by, v.x - hx) * 180) / Math.PI;
    show("strike", art.weapon(6), hx, by, 270, [{ transform: at(0, 40, angle + 180, 0.3), opacity: 0 }, { transform: at(0, 0, angle + 180, 1.1), opacity: 1, offset: 0.2 }, { transform: at(0, 0, angle + 180, 1), opacity: 1, offset: 0.85 }, { transform: at(0, 30, angle + 180, 0.7), opacity: 0 }], 820);
    const hits = [[36, 32], [62, 42], [45, 55], [66, 28], [34, 48], [56, 34], [50, 44]];
    hits.forEach(([px, py], i) => {
      const tx = v.r.left + (v.r.width * px) / 100;
      const ty = v.r.top + (v.r.height * py) / 100;
      const a = (Math.atan2(ty - by, tx - hx) * 180) / Math.PI;
      const start = 170 + i * 62;
      show("arrow", "", tx, ty, 90, [{ transform: `translate(${hx - tx}px, ${by - ty}px) rotate(${a}deg)` }, { transform: `rotate(${a}deg)` }], 110, start, "linear").animate([{ visibility: "hidden" }, { visibility: "visible" }], { duration: 1, delay: start, fill: "both" });
      later(start + 110, () => {
        v.mark("stuck", px, py, a);
        v.flinch(0, (tx - v.x) * 0.12, -7);
        burst(tx, ty, "wood", 4);
      });
    });
    const hit = 170 + 6 * 62 + 110;
    later(hit + 130, () => {
      v.el.style.transformOrigin = "100% 100%";
      v.end([{ transform: "none" }, { transform: "rotate(-9deg)", offset: 0.2 }, { transform: "rotate(94deg)", opacity: 1, offset: 0.7 }, { transform: "rotate(88deg) translateY(30px)", opacity: 0 }], 850, "ease-in");
      later(560, () => dust(v.r.right, v.r.bottom, v.r.height));
    });
    return hit;
  },
  // Warhammer: swings over in an arc, lands face-first on the top edge, and drives the card flat into the floor.
  7: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 2.5;
    const m = v.x < innerWidth / 2 ? 1 : -1; // which side the handle sticks out
    const face: Point = [60 - 37 * m, 33];
    const land = 470;
    const flat = land + 70;
    const thick = 0.07;
    // Where your hands are when the head is resting on the card's top edge.
    const reach = (79 / 120) * size;
    const rise = (37 / 120) * size;
    const top = (ms: number) => mix(-H / 2, H / 2 - H * thick, part(ms, land, flat));
    show("strike", art.weapon(7), v.x, v.y, size, film(1050, (ms) => {
      const opacity = Math.min(part(ms, 0, 80), 1 - part(ms, 930, 1050));
      if (ms < land) {
        const heave = part(ms, 200, 370);
        const turn = mix(mix(mix(-6, 16, slowOut(part(ms, 0, 190))), -25, heave), -90, slowIn(part(ms, 350, land)));
        return { transform: pose(size, HANDLE_END, m * reach, mix(H * 0.6, -H / 2 - rise, slowOut(heave)), m * turn), opacity };
      }
      const bounce = Math.sin(part(ms, flat, flat + 110) * Math.PI) * 16;
      const lift = slowIn(part(ms, 800, 1050));
      return { transform: pose(size, face, 0, top(ms) - bounce - lift * H * 0.8, m * (-90 + lift * 35)), opacity };
    }), 1050, 0, "linear");
    later(land, () => {
      burst(v.x, v.r.top, "steel", 12);
    });
    // Same clock as the hammer, so the card's top edge stays right under its face.
    v.el.style.transformOrigin = "50% 100%";
    v.end(film(1000, (ms) => {
      const t = part(ms, 0, flat - land);
      const wobble = Math.sin(ms / 28) * 0.03 * part(ms, 70, 100) * (1 - part(ms, 90, 420));
      return { transform: `scale(${mix(1, 1.45, t) + wobble}, ${mix(1, thick, t)})`, opacity: 1 - part(ms, 780, 1000) };
    }), 1000, "linear", land);
    later(flat, () => {
      const floor = v.r.bottom;
      for (let i = 0; i < 3; i++) show("ring", "", v.x, floor, w * 2.6, [{ transform: "scale(.1, .03)", opacity: 1 }, { transform: "scale(1.4, .4)", opacity: 0 }], 620, i * 110);
      crackScreen(v.x, floor);
      dust(v.x, floor, w * 2.2, 18);
      burst(v.x, floor, "steel", 22);
      pulse(document.body, "quake", 520);
    });
    return flat;
  },
  // Storm staff: a thundercloud gathers over the card and empties itself into it. Only ash is left.
  8: (v) => {
    const w = v.r.width;
    const size = w * 1.15;
    const base = Math.max(50, v.r.top - 30); // the bottom of the cloud
    show("strike", art.weapon(8), v.x, v.y, size, film(950, (ms) => ({ transform: pose(size, ORB, 0, v.r.height * 0.5 + mix(90, 6, slowOut(part(ms, 0, 220))) - Math.sin(part(ms, 300, 620) * Math.PI) * 14, 0), opacity: Math.min(part(ms, 0, 120), 1 - part(ms, 800, 950)) })), 950, 0, "linear");
    show("stormcloud", "<i></i><i></i><i></i><i></i>", v.x, base - w * 0.2, w * 1.5, [{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.35 }, { transform: "scale(1.04)", opacity: 1, offset: 0.75 }, { transform: "scale(1.25)", opacity: 0 }], 1000);
    const bolt = (tx: number, ty: number) => {
      const sx = v.x + (Math.random() - 0.5) * w * 0.8;
      const n = 7;
      let d = `M${sx} ${base}`;
      for (let i = 1; i <= n; i++) {
        const x = mix(sx, tx, i / n) + (i < n ? (Math.random() - 0.5) * w * 0.3 : 0);
        d += ` L${x.toFixed(0)} ${mix(base, ty, i / n).toFixed(0)}`;
      }
      return `<path d="${d}"/><path class="core" d="${d}"/>`;
    };
    const zap = (spread: number) => spawn("bolt", 0, 0, 340, `<svg width="${innerWidth}" height="${innerHeight}">${[-1, 0, 1].map((k) => bolt(v.x + k * w * spread, v.y + (k ? v.r.height * 0.22 : -v.r.height * 0.06))).join("")}</svg>`);
    later(360, () => {
      flash("storm");
      zap(0.1);
      v.el.classList.add("fried");
      burst(v.x, v.y, "volt", 26);
      pulse(document.body, "jolt", 420);
      v.el.animate([0, 9, -8, 7, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
      later(170, () => zap(0.36));
      later(400, () => {
        v.end([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(100% 0 0 0)" }], 520, "linear");
        for (let i = 0; i < 5; i++) later(i * 95, () => burst(v.x + (Math.random() - 0.5) * w * 0.7, v.r.top + (v.r.height * (i + 0.5)) / 5, "ash", 11));
      });
    });
    return 360;
  },
  // Longsword: two clean cuts, corner to corner. A pause. Then the card notices.
  9: (v) => {
    const size = v.r.width * 1.8;
    const X = v.r.width * 0.5;
    const Y = v.r.height * 0.5;
    const slope = (Math.atan2(Y, X) * 180) / Math.PI;
    [1, -1].forEach((m, i) => {
      const delay = i * 210;
      // The tip runs along the diagonal while your hand stays low, as in a real swing.
      show("strike", art.weapon(9), v.x, v.y, size, film(230, (ms) => {
        const t = mix(-1.35, 1.35, part(ms, 30, 170));
        return { transform: pose(size, SWORD_TIP, m * X * t, Y * t, m * mix(-10, 88, part(ms, 30, 200))), opacity: Math.min(part(ms, 0, 30), 1 - part(ms, 180, 230)) };
      }), 230, delay, "linear");
      const line = `rotate(${m === 1 ? slope : 180 - slope}deg)`;
      show("cutline", "", v.x, v.y, Math.hypot(X, Y) * 2.7, [{ transform: `${line} scaleX(0)`, transformOrigin: "50% 50%" }, { transform: `${line} translateX(-50%) scaleX(0)`, offset: 0.001 }, { transform: `${line} scaleX(1)`, offset: 0.3 }, { transform: `${line} scaleX(1)`, opacity: 1, offset: 0.6 }, { transform: `${line} scale(1, 0)`, opacity: 0 }], 470, delay + 30, "linear");
    });
    later(510, () => {
      v.cut([["0 0, 100% 0, 50% 50%", 0, -230, 30], ["100% 0, 100% 100%, 50% 50%", 210, 20, 70], ["100% 100%, 0 100%, 50% 50%", 20, 230, -25], ["0 100%, 0 0, 50% 50%", -210, 20, -70]]);
      burst(v.x, v.y, "steel", 30);
    });
    return 510;
  },
  // Flaming greatsword: one enormous overhead swing that comes down through the card and sets the table on fire.
  10: (v) => {
    const H = v.r.height;
    const W = v.r.width;
    const size = Math.min(H * 2.1, 760);
    const m = v.x < innerWidth / 2 ? -1 : 1; // 1 = swung from the left
    const slope = 29; // the cut climbs this many degrees across the card
    const a = (slope * Math.PI) / 180;
    const arm = (68 / 120) * size; // handle end to the middle of the blade, which goes through the card's centre
    const px = -m * arm * Math.cos(a);
    const py = arm * Math.sin(a);
    const land = 500;
    const turn = (ms: number) => (ms < 360 ? mix(-35, -62, slowOut(part(ms, 0, 280))) : ms < land ? mix(-62, 90 - slope, slowIn(part(ms, 360, land))) : mix(90 - slope, 90 - slope + 5, slowOut(part(ms, land, land + 160))));
    show("strike", art.weapon(10), v.x, v.y, size, film(1050, (ms) => ({ transform: pose(size, HANDLE_END, px, py, m * turn(ms), mix(0.8, 1, slowOut(part(ms, 0, 200)))), opacity: Math.min(part(ms, 0, 90), 1 - part(ms, 680, 880)) })), 1050, 0, "linear");
    show("firearc", "", v.x + px, v.y + py, size / 2, film(300, (ms) => ({ transform: `rotate(${m * turn(ms + 400)}deg) scale(${4 * m}, 4)`, opacity: Math.min(part(ms, 0, 40), 1 - part(ms, 130, 300)) })), 300, 400, "linear");
    later(land, () => {
      flash("red");
      const lift = 50 * Math.tan(a) * (W / H); // how far the cut is from the middle at each side, in % of the height
      const left = 50 + m * lift;
      const right = 50 - m * lift;
      v.cut([[`0 0, 100% 0, 100% ${right}%, 0 ${left}%`, m * 120, -150, m * 38], [`0 ${left}%, 100% ${right}%, 100% 100%, 0 100%`, -m * 50, 210, -m * 24]], "burning");
      for (let i = 0; i < 13; i++) {
        const x = v.x + (i - 6) * W * 0.24;
        const tall = 90 + Math.random() * 130 - Math.abs(i - 6) * 8;
        show("blaze", "<i></i><i></i>", x, v.r.bottom - tall / 2, tall, [{ transform: "translateY(50%) scale(.6, 0)", opacity: 1 }, { transform: "scale(1, 1.15)", opacity: 1, offset: 0.35 }, { transform: "translateY(-14%) scale(.5, .9)", opacity: 0 }], 850, 60 + Math.abs(i - 6) * 45);
      }
      burst(v.x, v.y, "ember", 44);
      crackScreen(v.x, v.y);
      pulse(document.body, "quake", 520);
    });
    return land;
  },
};

/** Bare hands: a flurry of comic-book punches, then an uppercut into orbit. */
const FISTS: Attack = (v) => {
  const w = v.r.width;
  const H = v.r.height;
  const size = w * 0.8;
  const words = ["Pow", "Bam", "Thwack"];
  [[-1, -0.2], [1, -0.02], [-1, 0.14]].forEach(([side, h], i) => {
    const delay = i * 130;
    const x = side * w * 0.14;
    show("starburst", `<b>${words[i]}</b>`, v.x + x, v.y + h * H, w * 0.8, [{ transform: "scale(0) rotate(-30deg)" }, { transform: `scale(1.1) rotate(${side * 12}deg)`, opacity: 1, offset: 0.35 }, { transform: `scale(1) rotate(${side * 12}deg)`, opacity: 1, offset: 0.7 }, { transform: "scale(1.2)", opacity: 0 }], 420, delay + 90);
    show("strike", art.fist(), v.x, v.y, size, film(230, (ms) => {
      const away = ms < 90 ? 1 - slowIn(part(ms, 0, 90)) : slowIn(part(ms, 120, 230));
      return { transform: pose(size, KNUCKLES, x + side * w * 1.2 * away, h * H, side * -85, mix(1.25, 0.9, away)), opacity: Math.min(part(ms, 0, 30), 1 - part(ms, 190, 230)) };
    }), 230, delay, "linear");
    v.flinch(delay + 90, -side * 26, -6);
  });
  const land = 540;
  const big = w * 1.25;
  const push = H * 0.75;
  show("strike", art.fist(), v.x, v.y, big, film(420, (ms) => {
    const y = ms < 160 ? mix(H * 1.5, H / 2, slowIn(part(ms, 0, 160))) : H / 2 - push * slowOut(part(ms, 160, 260)) + H * 1.4 * slowIn(part(ms, 290, 420));
    return { transform: pose(big, KNUCKLES, 0, y, 0), opacity: part(ms, 0, 30) };
  }), 420, land - 160, "linear");
  v.end(film(800, (ms) => {
    const y = ms < 100 ? -push * slowOut(part(ms, 0, 100)) : mix(-push, -innerHeight * 1.1, part(ms, 100, 800));
    return { transform: `translateY(${y}px) rotate(${1260 * part(ms, 80, 800)}deg) scale(${mix(1, 0.3, part(ms, 80, 800))})` };
  }), 800, "linear", land);
  later(land, () => {
    burst(v.x, v.r.bottom, "ember", 20);
    later(620, () => show("twinkle", "", v.x, 46, 90, [{ transform: "scale(0)" }, { transform: "scale(1) rotate(90deg)", offset: 0.4 }, { transform: "scale(0) rotate(180deg)" }], 500));
  });
  return land;
};

/** Fight and win: plays the weapon's attack (null = bare hands). Returns ms until the hit lands. */
export function strike(card: HTMLElement, weapon: number | null, boss: boolean, from: [number, number]): number {
  const v = new Victim(card);
  const hit = (weapon === null ? FISTS : ATTACKS[weapon])(v, from);
  later(hit, () => {
    if (!boss) return v.soul();
    // Slaying the BBEG deserves everything at once.
    flash("white");
    show("bossrays", "", v.x, v.y, 400, [{ transform: "scale(0)", opacity: 1 }, { transform: "scale(3.8) rotate(50deg)", opacity: 0.9, offset: 0.5 }, { transform: "scale(4.5) rotate(90deg)", opacity: 0 }], 2000);
    for (let i = 0; i < 5; i++) later(i * 170, () => burst(v.x + Math.random() * 260 - 130, v.y + Math.random() * 260 - 130, i % 2 ? "ember" : "gold", 26));
    show("slain", "BBEG slain", innerWidth / 2, innerHeight * 0.3, 10, [{ transform: "scale(4)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.2 }, { transform: "scale(1.05)", opacity: 1, offset: 0.8 }, { transform: "scale(1.4)", opacity: 0 }], 2000, 200);
    v.soul();
  });
  return hit;
}

/** How long after the killing blow you've hit the floor and lain there a moment, so the end screen can wait for it. */
export const FALL = 1650;
let fallen: Animation[] = [];

/** Fight and lose: the monster knocks you down. The room blurs, tips over sideways and lands with a bump. */
export function collapse(card: HTMLElement): number {
  standUp();
  const v = new Victim(card);
  const W = innerWidth;
  const H = innerHeight;
  const blow = 480;
  const life = blow + FALL;
  const big = Math.max(W / v.r.width, H / v.r.height) * 1.1;
  const loom = Math.min(H * 0.62, W * 0.8) / v.r.height; // it has to fit lying down too

  // How far you've tipped over, in degrees: stagger one way, topple the other, bounce off the floor.
  const beats: [ms: number, turn: number, ease: (t: number) => number][] = [[blow, 0, slowOut], [blow + 300, 7, slowOut], [blow + 760, -84, slowIn], [blow + 900, -73, slowOut], [blow + 1040, -82, slowIn], [blow + 1130, -79, slowOut], [blow + 1230, -81, slowIn], [life, -83, slowOut]];
  const turn = (ms: number) => {
    const n = beats.findIndex(([t]) => ms < t);
    if (n === 0) return 0;
    if (n < 0) return -83;
    return mix(beats[n - 1][1], beats[n][1], beats[n][2](part(ms, beats[n - 1][0], beats[n][0])));
  };
  const drop = (ms: number) => -H * 0.1 * slowIn(part(ms, blow + 300, blow + 760));
  const camera = (ms: number) => `translateY(${drop(ms)}px) rotate(${turn(ms)}deg)`;
  /** Zoom needed for the scenery to still fill the screen at this angle. */
  const cover = (ms: number) => {
    const a = (Math.abs(turn(ms)) * Math.PI) / 180;
    const h = H + 2 * Math.abs(drop(ms));
    return Math.max((W * Math.cos(a) + h * Math.sin(a)) / W, (W * Math.sin(a) + h * Math.cos(a)) / H);
  };

  // Everything turns around the middle of the screen, so it moves as one room.
  const run = (el: HTMLElement, step: (ms: number) => Keyframe) => el.animate(film(life, step), { duration: life, fill: "both" });
  const app = document.querySelector<HTMLElement>("#app")!;
  const r = app.getBoundingClientRect();
  app.style.transformOrigin = `${W / 2 - r.left}px ${H / 2 - r.top}px`;
  const world = run(app, (ms) => ({ transform: camera(ms) }));
  fallen = [world, run(document.querySelector<HTMLElement>("#scene")!, (ms) => ({ transform: `${camera(ms)} scale(${cover(ms)})` }))];
  document.body.classList.add("falling");
  later(life, () => fallen[0] === world && document.body.classList.add("down"));

  // The monster lunges, then stands over you.
  const [cx, cy] = [v.x - W / 2, v.y - H / 2];
  v.el.style.zIndex = "2";
  v.el.style.transformOrigin = `${W / 2 - v.r.left}px ${H / 2 - v.r.top}px`;
  v.end(film(life, (ms) => {
    const lunge = slowIn(part(ms, 170, blow));
    const back = Math.sin(Math.PI * part(ms, 0, 300)) * 0.12;
    const size = ms < blow ? mix(1, big, lunge) - back : mix(big, loom, slowOut(part(ms, blow, blow + 420)));
    return { transform: `${camera(ms)} translate(${cx * (1 - lunge)}px, ${cy * (1 - lunge)}px) scale(${size}) translate(${-cx}px, ${-cy}px)`, opacity: 1 - part(ms, life - 380, life) };
  }), life, "linear");

  const haze = spawn("haze", 0, 0, 600000, `<div class="blur"></div><div class="red"></div>`);
  const [blur, red] = haze.children as HTMLCollectionOf<HTMLElement>;
  run(blur, (ms) => ({ opacity: part(ms, blow, blow + 600) }));
  run(red, (ms) => ({ opacity: ms < blow ? 0 : mix(1, 0.45, part(ms, blow, blow + 350)) }));
  later(blow, () => pulse(document.body, "quake", 520));
  return blow;
}

/** Back on your feet, for the next game. */
export function standUp(): void {
  fallen.forEach((a) => a.cancel());
  fallen = [];
  document.querySelector("#fx .haze")?.remove();
  document.body.classList.remove("falling", "down");
}

/** Drink: the bottle tips and its contents stream into your health. */
export function drink(card: HTMLElement, target: Element): number {
  const v = new Victim(card);
  const [tx, ty] = centre(target);
  v.end([{ transform: "none", opacity: 1 }, { transform: "scale(1.06)", opacity: 1, offset: 0.2 }, { transform: "scale(.7)", opacity: 0 }], 420);
  const picture = card.querySelector(".face > .art")!.outerHTML;
  const mx = v.x;
  const my = v.y - 40;
  const lean = tx < mx ? -1 : 1;
  show("strike", picture, mx, my, v.r.width * 0.95, [{ transform: at(0, 30, 0, 0.9) }, { transform: at(0, -20, lean * 125, 1.1), offset: 0.3 }, { transform: at(0, -24, lean * 135, 1.1), opacity: 1, offset: 0.75 }, { transform: at(0, -40, lean * 200, 0.3), opacity: 0 }], 950);
  for (let i = 0; i < 26; i++) {
    const d = 9 + Math.random() * 15;
    show("drop", "", mx + lean * v.r.width * 0.3, my, d, [{ transform: "scale(.3)", opacity: 0 }, { transform: `translate(${(tx - mx) * 0.4 + Math.random() * 60 - 30}px, ${(ty - my) * 0.35 + 70 + Math.random() * 40}px)`, opacity: 1, offset: 0.45 }, { transform: `translate(${tx - mx - lean * v.r.width * 0.3}px, ${ty - my}px) scale(.5)`, opacity: 0.9 }], 480, 230 + i * 17, "ease-in-out");
  }
  return 640;
}

/** Pick up: the weapon bursts out of its card in a blaze of glory and spins into your hand. */
export function claim(card: HTMLElement, target: Element): number {
  const v = new Victim(card);
  const [tx, ty] = centre(target);
  show("halo", "", v.x, v.y, v.r.height * 1.9, [{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1) rotate(40deg)", opacity: 1, offset: 0.4 }, { transform: "scale(.5) rotate(90deg)", opacity: 0 }], 800);
  v.end([{ transform: "none", opacity: 1 }, { transform: "perspective(800px) rotateY(180deg) scale(.6)", opacity: 0 }], 420);
  show("strike", card.querySelector(".face > .art")!.outerHTML, v.x, v.y, v.r.width, [{ transform: at(0, -10, 0, 0.9) }, { transform: at(0, -60, 0, 1.45), offset: 0.35 }, { transform: at(0, -64, 0, 1.45), offset: 0.55 }, { transform: at(tx - v.x, ty - v.y, 720, 0.35) }], 760, 0, "ease-in-out");
  burst(v.x, v.y, "steel", 18);
  return 640;
}
