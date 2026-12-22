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
  end(frames: Frames, duration: number, easing = IN): void {
    this.el.animate(frames, { duration, easing, fill: "forwards" }).onfinish = () => this.el.remove();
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
  /** The monster's ghost drifts off, unimpressed. */
  soul(): void {
    const picture = this.card.querySelector(".face > .art");
    if (picture) show("soul", picture.outerHTML, this.x, this.y - 10, this.r.width * 0.8, [{ transform: "scale(.6)", opacity: 0 }, { transform: "translate(18px,-60px)", opacity: 0.75, offset: 0.3 }, { transform: "translate(-18px,-150px) scale(1.05)", opacity: 0.5, offset: 0.7 }, { transform: "translate(10px,-250px) scale(1.2)", opacity: 0 }], 1500, 120, "linear");
  }
}

const at = (dx: number, dy: number, turn: number, scale = 1) => `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${scale})`;

type Attack = (v: Victim, from: [number, number]) => number;

const ATTACKS: Record<number, Attack> = {
  // Dagger: three quick stabs from alternating sides, then the card topples over backwards.
  2: (v) => {
    const w = v.r.width;
    [[1, -0.22], [-1, 0.02], [1, 0.2]].forEach(([side, h], i) => {
      const y = v.y + h * v.r.height;
      show("strike", art.weapon(2), v.x, y, w * 0.8, [{ transform: at(side * w * 1.5, 0, side * -90), opacity: 0 }, { transform: at(side * w * 0.34, 0, side * -90), opacity: 1, offset: 0.45 }, { transform: at(side * w * 0.34, 0, side * -90), opacity: 1, offset: 0.6 }, { transform: at(side * w * 1.3, -30, side * -120), opacity: 0 }], 240, i * 135, "ease-out");
      v.flinch(i * 135 + 105, -side * 16);
      later(i * 135 + 105, () => {
        v.mark("stab", 50 + side * 6, 50 + h * 100, side * 8);
        burst(v.x, y, "ember", 7);
      });
    });
    later(400, () => v.end([{ transform: "perspective(700px)" }, { transform: `perspective(700px) translateY(${v.r.height * 0.45}px) rotateX(-88deg)`, opacity: 0.2 }], 420));
    return 400;
  },
  // Whip: cracks out from your hand, wraps the card, and yanks it spinning off the table.
  3: (v, [hx, hy]) => {
    const side = v.x < innerWidth / 2 ? 1 : -1;
    const lash = (bend: number) => `M${hx} ${hy} C${hx + side * bend} ${hy - 220}, ${v.x + side * bend} ${v.y + 180}, ${v.x} ${v.y} q${-side * 60} -60 ${-side * 10} -90 q${side * 60} -10 ${side * 20} 50`;
    spawn("lash", 0, 0, 620, `<svg width="${innerWidth}" height="${innerHeight}"><path pathLength="1" d="${lash(260)}"/><path class="hot" pathLength="1" d="${lash(260)}"/></svg>`);
    later(290, () => {
      show("starburst", "", v.x, v.y, v.r.width * 1.3, [{ transform: "scale(.1)" }, { transform: "scale(1) rotate(25deg)", opacity: 1, offset: 0.4 }, { transform: "scale(1.3)", opacity: 0 }], 320);
      v.end([{ transform: "none" }, { transform: `translate(${side * 120}px, -120px) rotate(${side * 260}deg) scale(.9)`, offset: 0.35 }, { transform: `translate(${side * innerWidth * 0.7}px, ${innerHeight * 0.5}px) rotate(${side * 1080}deg) scale(.4)` }], 850, "ease-in");
    });
    return 290;
  },
  // Spear: thrown the width of the screen, straight through, and it keeps going with the card on it.
  4: (v) => {
    const side = v.x < innerWidth / 2 ? 1 : -1;
    const size = v.r.width * 1.9;
    const far = innerWidth * 0.8;
    show("strike", art.weapon(4), v.x, v.y, size, [{ transform: at(-side * far, -60, side * 84) }, { transform: at(side * size * 0.12, 0, side * 90), offset: 0.3 }, { transform: at(side * size * 0.12 + side * 26, 0, side * 90), offset: 0.38 }, { transform: at(side * size * 0.12 + side * 14, 0, side * 90), offset: 0.55 }, { transform: at(side * far, 120, side * 110) }], 1000, 0, "linear");
    show("windline", "", v.x - side * far * 0.4, v.y, far * 0.8, [{ transform: "scaleX(0)", opacity: 0 }, { transform: "none", opacity: 0.9, offset: 0.6 }, { transform: "scaleY(.1)", opacity: 0 }], 460);
    later(300, () => {
      burst(v.x + side * 30, v.y, "steel", 18);
      v.el.animate([{ transform: "none" }, { transform: `translateX(${side * 26}px) rotate(${side * 3}deg)`, offset: 0.12 }, { transform: `translateX(${side * 14}px)`, offset: 0.36 }, { transform: `translate(${side * far}px, 120px) rotate(${side * 40}deg)` }], { duration: 700, fill: "forwards" }).onfinish = () => v.el.remove();
    });
    return 300;
  },
  // Axe: tumbles end over end out of your hand and splits the card like firewood.
  5: (v, [hx, hy]) => {
    const size = v.r.width * 1.25;
    show("strike", art.weapon(5), v.x, v.y - v.r.height * 0.18, size, [{ transform: at(hx - v.x, hy - v.y, -1080, 0.4) }, { transform: at((hx - v.x) * 0.5, (hy - v.y) * 0.5 - 220, -540, 1.1), offset: 0.3 }, { transform: at(0, 0, 60, 1.15), offset: 0.55 }, { transform: at(0, v.r.height * 0.3, 80, 1.1), offset: 0.64 }, { transform: at(0, v.r.height * 0.3, 80), opacity: 1, offset: 0.85 }, { transform: at(0, v.r.height * 0.5, 95), opacity: 0 }], 800, 0, "linear");
    later(440, () => {
      v.cut([["-20% -20%, 50% -20%, 46% 20%, 54% 45%, 47% 75%, 50% 120%, -20% 120%", -170, 160, -55], ["120% -20%, 50% -20%, 46% 20%, 54% 45%, 47% 75%, 50% 120%, 120% 120%", 170, 160, 55]]);
      burst(v.x, v.y, "wood", 22);
      pulse(document.body, "jolt", 420);
    });
    return 440;
  },
  // Bow: draw, then a volley. The card ends up a pincushion and keels over.
  6: (v, [hx, hy]) => {
    const angle = (Math.atan2(v.y - hy, v.x - hx) * 180) / Math.PI;
    show("strike", art.weapon(6), hx, hy - 40, 270, [{ transform: at(0, 40, angle + 180, 0.3), opacity: 0 }, { transform: at(0, 0, angle + 180, 1.1), opacity: 1, offset: 0.2 }, { transform: at(0, 0, angle + 180, 1), opacity: 1, offset: 0.85 }, { transform: at(0, 30, angle + 180, 0.7), opacity: 0 }], 820);
    const hits = [[34, 30], [62, 40], [45, 55], [70, 24], [30, 62], [54, 38], [50, 46]];
    hits.forEach(([px, py], i) => {
      const tx = v.r.left + (v.r.width * px) / 100;
      const ty = v.r.top + (v.r.height * py) / 100;
      const a = (Math.atan2(ty - hy + 40, tx - hx) * 180) / Math.PI;
      const start = 170 + i * 62;
      show("arrow", "", tx, ty, 90, [{ transform: `translate(${hx - tx}px, ${hy - 40 - ty}px) rotate(${a}deg)`, opacity: 1 }, { transform: `rotate(${a}deg)`, opacity: 1 }], 120, start, "linear");
      v.flinch(start + 110, (tx - v.x) * 0.15, -7);
      later(start + 120, () => v.mark("stuck", px, py, a));
    });
    const hit = 170 + 6 * 62 + 120;
    later(hit, () => {
      v.el.style.transformOrigin = "100% 100%";
      v.end([{ transform: "none" }, { transform: "rotate(-9deg)", offset: 0.2 }, { transform: "rotate(94deg)", opacity: 1, offset: 0.7 }, { transform: "rotate(88deg) translateY(30px)", opacity: 0 }], 850, "ease-in");
      later(560, () => dust(v.r.right, v.r.bottom, v.r.height));
    });
    return hit;
  },
  // Warhammer: hangs in the air for a beat, then flattens the card and most of the floor.
  7: (v) => {
    const size = v.r.width * 1.7;
    const land = v.r.height * 0.28;
    show("strike", art.weapon(7), v.x, v.y, size, [{ transform: at(0, -innerHeight, 150) }, { transform: at(0, -v.r.height * 0.75, 200, 1.05), offset: 0.28 }, { transform: at(0, -v.r.height * 0.85, 205, 1.1), offset: 0.42 }, { transform: at(0, land, 180, 1.1), offset: 0.52 }, { transform: at(0, land - 16, 180, 1.1), offset: 0.6 }, { transform: at(0, land, 180, 1.1), opacity: 1, offset: 0.8 }, { transform: at(0, -100, 170, 1), opacity: 0 }], 960, 0, "linear");
    later(500, () => {
      const floor = v.r.bottom;
      v.el.style.transformOrigin = "50% 100%";
      v.end([{ transform: "none" }, { transform: "scale(1.7, .06)", opacity: 1, offset: 0.12 }, { transform: "scale(1.6, .09)", opacity: 1, offset: 0.7 }, { transform: "scale(1.9, .02)", opacity: 0 }], 900, "ease-out");
      for (let i = 0; i < 3; i++) show("ring", "", v.x, floor, v.r.width * 2.6, [{ transform: "scale(.1, .03)", opacity: 1 }, { transform: "scale(1.4, .4)", opacity: 0 }], 620, i * 110);
      crackScreen(v.x, floor);
      dust(v.x, floor, v.r.width * 2.2, 18);
      burst(v.x, floor, "steel", 22);
      pulse(document.body, "quake", 520);
    });
    return 500;
  },
  // Storm staff: calls lightning down through the ceiling and leaves only ash.
  8: (v) => {
    const w = v.r.width;
    show("strike", art.weapon(8), v.x, v.r.bottom - 10, w * 1.2, [{ transform: at(0, 160, 0, 0.6), opacity: 0 }, { transform: at(0, 0, 0, 1), opacity: 1, offset: 0.3 }, { transform: at(0, -18, 0, 1.12), opacity: 1, offset: 0.6 }, { transform: at(0, 60, 0, 0.8), opacity: 0 }], 900);
    show("stormcloud", "", v.x, v.r.top - 40, w * 2.4, [{ transform: "scale(.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.4 }, { transform: "scale(1.1)", opacity: 0 }], 950);
    const bolt = () => {
      let d = `M${v.x + Math.random() * 160 - 80} -10`;
      const n = 9;
      const sx = v.x + Math.random() * 200 - 100;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const x = sx + (v.x - sx) * t + (i < n ? Math.random() * 90 - 45 : 0);
        const y = v.y * t;
        d += ` L${x.toFixed(0)} ${y.toFixed(0)}`;
        if (i % 3 === 1) d += ` l${(Math.random() * 120 - 60).toFixed(0)} 60 M${x.toFixed(0)} ${y.toFixed(0)}`;
      }
      return `<path d="${d}"/><path class="core" d="${d}"/>`;
    };
    later(380, () => {
      flash("storm");
      spawn("bolt", 0, 0, 480, `<svg width="${innerWidth}" height="${innerHeight}">${bolt()}${bolt()}${bolt()}</svg>`);
      v.el.classList.add("fried");
      burst(v.x, v.y, "volt", 26);
      pulse(document.body, "jolt", 420);
      later(330, () => burst(v.x, v.y, "ash", 40));
      v.end([{ clipPath: "inset(0 0 0 0)", opacity: 1 }, { clipPath: "inset(0 0 0 0)", opacity: 1, offset: 0.4 }, { clipPath: "inset(100% 0 0 0)", opacity: 0.6 }], 850, "linear");
    });
    return 380;
  },
  // Longsword: two clean crossing cuts. A pause. Then the card notices.
  9: (v) => {
    const size = v.r.width * 1.7;
    show("strike", art.weapon(9), v.x, v.y, size, [{ transform: at(-v.r.width, -v.r.height * 0.6, -80), opacity: 0 }, { transform: at(-v.r.width * 0.5, -v.r.height * 0.4, -40), opacity: 1, offset: 0.14 }, { transform: at(v.r.width * 0.6, v.r.height * 0.4, 130), offset: 0.34 }, { transform: at(v.r.width * 0.7, -v.r.height * 0.4, 60), offset: 0.52 }, { transform: at(-v.r.width * 0.6, v.r.height * 0.4, -130), opacity: 1, offset: 0.72 }, { transform: at(-v.r.width, v.r.height * 0.3, -170), opacity: 0 }], 520, 0, "linear");
    [[38, 90], [-38, 260]].forEach(([turn, delay]) => show("cutline", "", v.x, v.y, v.r.height * 2, [{ transform: `rotate(${turn > 0 ? 45 : 135}deg) scaleX(0)`, opacity: 1 }, { transform: `rotate(${turn > 0 ? 45 : 135}deg) scaleX(1)`, opacity: 1, offset: 0.4 }, { transform: `rotate(${turn > 0 ? 45 : 135}deg) scale(1, 0)`, opacity: 0 }], 420, delay));
    later(480, () => {
      v.cut([["-5% -5%, 105% -5%, 50% 50%", 0, -230, 30], ["105% -5%, 105% 105%, 50% 50%", 210, 20, 70], ["105% 105%, -5% 105%, 50% 50%", 20, 230, -25], ["-5% 105%, -5% -5%, 50% 50%", -210, 20, -70]]);
      burst(v.x, v.y, "steel", 30);
    });
    return 480;
  },
  // Flaming greatsword: one enormous overhead swing that sets the whole table on fire.
  10: (v) => {
    const size = Math.min(v.r.height * 2.3, 760);
    const sword = show("strike big", art.weapon(10), v.x, v.y + size * 0.12, size, [{ transform: "rotate(-170deg) scale(.5)", opacity: 0 }, { transform: "rotate(-130deg) scale(1)", opacity: 1, offset: 0.25 }, { transform: "rotate(-140deg) scale(1.04)", offset: 0.42 }, { transform: "rotate(28deg) scale(1.06)", offset: 0.56 }, { transform: "rotate(38deg)", opacity: 1, offset: 0.8 }, { transform: "rotate(50deg) scale(.9)", opacity: 0 }], 1150, 0, "linear");
    sword.style.transformOrigin = "50% 92%";
    const arc = show("firearc", "", v.x, v.y + size * 0.54, size * 1.9, [{ transform: "rotate(-140deg)", opacity: 0 }, { transform: "rotate(-60deg)", opacity: 1, offset: 0.4 }, { transform: "rotate(20deg)", opacity: 0 }], 420, 470, "ease-out");
    arc.style.transformOrigin = "50% 50%";
    later(600, () => {
      flash("red");
      v.cut([["-20% -20%, 120% -20%, 120% 22%, -20% 78%", -90, -140, -40], ["-20% 78%, 120% 22%, 120% 120%, -20% 120%", 90, 210, 34]], "burning");
      for (let i = 0; i < 13; i++) {
        const x = v.x + (i - 6) * v.r.width * 0.27;
        const tall = 90 + Math.random() * 130 - Math.abs(i - 6) * 8;
        show("blaze", "<i></i><i></i>", x, v.r.bottom - tall / 2, tall, [{ transform: "translateY(50%) scale(.6, 0)", opacity: 1 }, { transform: "scale(1, 1.15)", opacity: 1, offset: 0.35 }, { transform: "translateY(-14%) scale(.5, .9)", opacity: 0 }], 850, Math.abs(i - 6) * 45);
      }
      burst(v.x, v.y, "ember", 44);
      crackScreen(v.x, v.y);
      pulse(document.body, "quake", 520);
    });
    return 600;
  },
};

/** Bare hands: a flurry of comic-book punches, then an uppercut into orbit. */
const FISTS: Attack = (v) => {
  const w = v.r.width;
  const words = ["Pow", "Bam", "Thwack"];
  [[-1, -0.15], [1, 0.05], [-1, 0.18]].forEach(([side, h], i) => {
    const y = v.y + h * v.r.height;
    const delay = i * 120;
    show("strike", art.fist(), v.x, y, w * 0.6, [{ transform: at(side * w * 1.4, 40, side * -80), opacity: 0 }, { transform: at(side * w * 0.2, 0, side * -80, 1.25), opacity: 1, offset: 0.5 }, { transform: at(side * w * 1.1, 10, side * -80), opacity: 0 }], 210, delay);
    v.flinch(delay + 90, -side * 26, -6);
    show("starburst", `<b>${words[i]}</b>`, v.x + side * w * 0.42, y - 20, w * 0.75, [{ transform: "scale(0) rotate(-30deg)" }, { transform: `scale(1.1) rotate(${side * 12}deg)`, opacity: 1, offset: 0.4 }, { transform: `scale(1) rotate(${side * 12}deg)`, opacity: 1, offset: 0.75 }, { transform: "scale(1.2)", opacity: 0 }], 460, delay + 85);
  });
  show("strike", art.fist(), v.x, v.r.bottom, w, [{ transform: at(0, 260, 0, 0.8), opacity: 0 }, { transform: at(0, -v.r.height * 0.35, 0, 1.3), opacity: 1, offset: 0.4 }, { transform: at(0, 120, 0, 1), opacity: 0 }], 460, 350);
  later(500, () => {
    burst(v.x, v.y, "ember", 20);
    v.end([{ transform: "none" }, { transform: `translateY(${-innerHeight * 1.1}px) rotate(1260deg) scale(.35)` }], 750, "cubic-bezier(.2,.6,.6,1)");
    later(560, () => show("twinkle", "", v.x, 46, 90, [{ transform: "scale(0)" }, { transform: "scale(1) rotate(90deg)", offset: 0.4 }, { transform: "scale(0) rotate(180deg)" }], 500));
  });
  return 500;
};

/** Fight and win: plays the weapon's attack (null = bare hands). Returns ms until the hit lands. */
export function strike(card: HTMLElement, weapon: number | null, boss: boolean, from: [number, number]): number {
  const v = new Victim(card);
  const hit = (weapon === null ? FISTS : ATTACKS[weapon])(v, from);
  later(hit, () => {
    if (!boss) return v.soul();
    // Slaying the BBEG deserves everything at once.
    flash("white");
    show("bossrays", "", v.x, v.y, 1500, [{ transform: "scale(0)", opacity: 1 }, { transform: "scale(1) rotate(50deg)", opacity: 0.9, offset: 0.5 }, { transform: "scale(1.2) rotate(90deg)", opacity: 0 }], 2000);
    for (let i = 0; i < 5; i++) later(i * 170, () => burst(v.x + Math.random() * 260 - 130, v.y + Math.random() * 260 - 130, i % 2 ? "ember" : "gold", 26));
    show("slain", "BBEG slain", innerWidth / 2, innerHeight * 0.3, 10, [{ transform: "scale(4)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.2 }, { transform: "scale(1.05)", opacity: 1, offset: 0.8 }, { transform: "scale(1.4)", opacity: 0 }], 2000, 200);
    v.soul();
  });
  return hit;
}

/** Fight and lose: the monster lunges out of its card and the lights go out between its teeth. */
export function devour(card: HTMLElement): number {
  const v = new Victim(card);
  const s = Math.max(innerWidth / v.r.width, innerHeight / v.r.height) * 1.1;
  v.el.style.zIndex = "2";
  v.end([{ transform: "none" }, { transform: "scale(.85)", offset: 0.25 }, { transform: "scale(.88) rotate(-4deg)", offset: 0.35 }, { transform: `translate(${innerWidth / 2 - v.x}px, ${innerHeight / 2 - v.y}px) scale(${s})`, opacity: 1, offset: 0.9 }, { transform: `translate(${innerWidth / 2 - v.x}px, ${innerHeight / 2 - v.y}px) scale(${s})`, opacity: 0 }], 900, "ease-in");
  const jaws = spawn("jaws", 0, 0, 1700, "<i></i><i></i>");
  jaws.style.zIndex = "3";
  later(720, () => pulse(document.body, "quake", 520));
  return 760;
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
