// One attack for each weapon in the Sunken Fortress. Same rules as attacks.ts: return how long until the blow lands.
import * as art from "./art";
import { type Attack, type Point, film, later, mix, part, pose, show, slowIn, slowOut } from "./attack-kit";
import { burst, crackScreen, dust, flash, pulse, spawn } from "./fx";

// The part of each drawing that does the hitting.
const DIRK_TIP: Point = [60, 14];
const PIN_END: Point = [60, 10];
const HOOK_CATCH: Point = [71, 38];
const HARPOON_TIP: Point = [60, 0];
const HARPOON_TAIL: Point = [60, 114];
const CUTLASS_TIP: Point = [62, 4];
const ANCHOR_CROWN: Point = [60, 8];
const MUZZLE: Point = [60, 5];
const TRIDENT_TIP: Point = [60, -2];

export const SUNKEN_ATTACKS: Record<number, Attack> = {
  // Dirk: thrown end over end. It pins the card up by its top edge, the card swings, and drops.
  2: (v, [hx, hy]) => {
    const size = v.r.width * 0.9;
    const H = v.r.height;
    const land = 300;
    const y = -H * 0.36;
    const side = v.x < innerWidth / 2 ? 1 : -1;
    show("strike", art.weapon(2), v.x, v.y, size, film(1000, (ms) => {
      const t = part(ms, 0, land);
      const turn = side * (mix(-900, -120, t) + (ms > land ? Math.sin((ms - land) / 22) * 9 * (1 - part(ms, land, land + 260)) : 0));
      return { transform: pose(size, DIRK_TIP, mix(hx - v.x, 0, t), mix(hy - v.y, y, t) - Math.sin(t * Math.PI) * 90, turn), opacity: 1 - part(ms, 860, 1000) };
    }), 1000, 0, "linear");
    later(land, () => {
      v.mark("stab", 50, 14, 0);
      burst(v.x, v.y + y, "steel", 14);
      v.el.style.transformOrigin = "50% 14%";
      v.end(film(900, (ms) => ({ transform: `translateY(${innerHeight * 0.9 * slowIn(part(ms, 430, 900))}px) rotate(${side * (Math.sin(ms / 75) * 26 * (1 - part(ms, 0, 520)) + 50 * part(ms, 430, 900))}deg)` })), 900, "linear");
    });
    return land;
  },
  // Belaying pin: bonk, bonk, BONK on top of the head.
  3: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 1.15;
    const m = v.x < innerWidth / 2 ? 1 : -1;
    const hits = [150, 330, 540];
    const squash = [0.93, 0.85, 0.66];
    const tall = (ms: number) => hits.reduce((s, h, i) => mix(s, squash[i], part(ms, h, h + 40)), 1);
    show("strike", art.weapon(3), v.x, v.y, size, film(760, (ms) => {
      const n = hits.findIndex((h) => ms < h);
      const from = n > 0 ? hits[n - 1] + 40 : 0;
      const up = n < 0 ? slowOut(part(ms, 600, 760)) : ms < from ? 0 : Math.sin(Math.PI * Math.min(1, part(ms, from, hits[n]) * 0.5 + (n ? 0 : 0.5)) + (n ? 0 : 0)) * (1 - slowIn(part(ms, from, hits[n])));
      const top = H / 2 - H * tall(ms);
      return { transform: pose(size, PIN_END, 0, top - up * H * 0.45, m * (-78 + up * 95)), opacity: Math.min(part(ms, 0, 40), 1 - part(ms, 680, 760)) };
    }), 760, 0, "linear");
    v.el.style.transformOrigin = "50% 100%";
    const stagger = v.el.animate(film(560, (ms) => ({ transform: `scale(${1 + (1 - tall(ms)) * 0.5}, ${tall(ms)})` })), { duration: 560, fill: "both" });
    ["Bonk", "Bonk", "Clonk"].forEach((word, i) => later(hits[i], () => {
      show("starburst", `<b>${word}</b>`, v.x - m * w * 0.3, v.r.bottom - H * squash[i] - 20, w * (0.6 + i * 0.12), [{ transform: "scale(0)" }, { transform: `scale(1.1) rotate(${i % 2 ? 12 : -12}deg)`, opacity: 1, offset: 0.3 }, { transform: "scale(1)", opacity: 1, offset: 0.7 }, { transform: "scale(1.2)", opacity: 0 }], 420);
      burst(v.x, v.r.bottom - H * squash[i], "gold", 6 + i * 5);
    }));
    later(580, () => {
      stagger.cancel();
      v.end(film(700, (ms) => ({ transform: `scale(1.17, .66) rotate(${Math.sin(ms / 60) * 7 * (1 - part(ms, 200, 300)) + m * -96 * slowIn(part(ms, 220, 560))}deg)`, opacity: 1 - part(ms, 520, 700) })), 700, "linear");
      later(520, () => dust(v.x, v.r.bottom, w * 1.4));
    });
    return hits[2];
  },
  // Boat hook: reaches up over the card, catches its top edge and hauls it under.
  4: (v) => {
    const H = v.r.height;
    const size = v.r.width * 1.9;
    const land = 400;
    const m = v.x < innerWidth / 2 ? 1 : -1;
    const down = (ms: number) => innerHeight * 1.1 * slowIn(part(ms, land + 210, land + 760)) + 12 * Math.abs(Math.sin(part(ms, land, land + 210) * Math.PI * 2));
    show("strike", art.weapon(4), v.x, v.y, size, film(1160, (ms) => {
      const y = ms < 270 ? mix(H * 1.3, -H * 0.66, slowOut(part(ms, 0, 270))) : mix(-H * 0.66, -H / 2, slowIn(part(ms, 290, land)));
      return { transform: `scaleX(${m}) ${pose(size, HOOK_CATCH, 0, y + down(ms), mix(-16, 3, part(ms, 200, land)))}`, opacity: part(ms, 0, 40) };
    }), 1160, 0, "linear");
    later(land, () => {
      burst(v.x, v.r.top, "steel", 14);
      pulse(document.body, "jolt", 420);
      v.end(film(760, (ms) => ({ transform: `translateY(${down(ms + land)}px) rotate(${m * 5 * Math.sin(ms / 40) * (1 - part(ms, 0, 300))}deg)` })), 760, "linear");
      later(640, () => burst(v.x, innerHeight - 30, "water", 26));
    });
    return land;
  },
  // Harpoon: fired on a line from your hand, then reeled in with the catch.
  5: (v, [hx, hy]) => {
    const size = v.r.width * 1.5;
    const angle = Math.atan2(v.x - hx, hy - v.y);
    const turn = (angle * 180) / Math.PI;
    const land = 230;
    const total = 1100;
    const far = Math.hypot(v.x - hx, v.y - hy) || 1;
    /** Where the point is, as a share of the way from your hand to the card. */
    const reach = (ms: number) => (ms < land ? part(ms, 0, land) : 1 - slowIn(part(ms, land + 330, total)) + 0.02 * Math.sin(ms / 14) * (1 - part(ms, land, land + 260)));
    const sink = (ms: number) => size * 0.13 * part(ms, land - 20, land);
    const small = (ms: number) => mix(1, 0.25, slowIn(part(ms, land + 330, total)));
    const tail = ((HARPOON_TAIL[1] - HARPOON_TIP[1]) / 120) * size;
    const rope = spawn("rope", 0, 0, total + 40, `<svg width="${innerWidth}" height="${innerHeight}"><line pathLength="1" x1="${hx}" y1="${hy}" x2="${v.x}" y2="${v.y}"/><line class="hot" pathLength="1" x1="${hx}" y1="${hy}" x2="${v.x}" y2="${v.y}"/></svg>`);
    for (const l of rope.querySelectorAll("line")) l.animate(film(total, (ms) => ({ strokeDasharray: `${Math.max(0, reach(ms) - (tail * small(ms)) / far)} 2` })), { duration: total, fill: "both" });
    show("strike", art.weapon(5), v.x, v.y, size, film(total, (ms) => {
      const back = (1 - reach(ms)) * far - sink(ms) * small(ms);
      return { transform: pose(size, HARPOON_TIP, -Math.sin(angle) * back, Math.cos(angle) * back, turn, small(ms)) };
    }), total, 0, "linear");
    later(land, () => {
      v.mark("stab big", 50, 50, 0);
      burst(v.x, v.y, "steel", 18);
      v.flinch(0, Math.sin(angle) * 22, -Math.cos(angle) * 22);
      v.end(film(total - land, (t) => {
        const back = (1 - reach(t + land)) * far;
        return { transform: `translate(${-Math.sin(angle) * back}px, ${Math.cos(angle) * back}px) rotate(${360 * slowIn(part(t, 330, total - land))}deg) scale(${small(t + land)})` };
      }), total - land, "linear");
      later(total - land - 40, () => burst(hx, hy, "water", 16));
    });
    return land;
  },
  // Cutlass: three strokes sign the card with a Z, and it falls apart along the lines.
  6: (v) => {
    const X = v.r.width / 2;
    const Y = v.r.height / 4;
    const size = v.r.width * 1.3;
    const strokes: [Point, Point][] = [[[-X, -Y], [X, -Y]], [[X, -Y], [-X, Y]], [[-X, Y], [X, Y]]];
    const beat = 130;
    show("strike", art.weapon(6), v.x, v.y, size, film(beat * 3 + 160, (ms) => {
      const n = Math.min(2, Math.floor(ms / beat));
      const t = part(ms - n * beat, 10, beat);
      const [[ax, ay], [bx, by]] = strokes[n];
      const over = n === 2 ? part(ms, beat * 3, beat * 3 + 160) * X : 0;
      return { transform: pose(size, CUTLASS_TIP, mix(ax * 1.15, bx * 1.15, t) + over, mix(ay, by, t) - over * 0.5, mix(-28, 28, (mix(ax, bx, t) / X + 1) / 2)), opacity: Math.min(part(ms, 0, 30), 1 - part(ms, beat * 3 + 40, beat * 3 + 160)) };
    }), beat * 3 + 160, 0, "linear");
    strokes.forEach(([[ax, ay], [bx, by]], i) => {
      const line = `rotate(${(Math.atan2(by - ay, bx - ax) * 180) / Math.PI}deg)`;
      show("cutline", "", v.x + (ax + bx) / 2, v.y + (ay + by) / 2, Math.hypot(bx - ax, by - ay) * 1.25, [{ transform: `${line} scaleX(0)` }, { transform: `${line} scaleX(1)`, offset: 0.25 }, { transform: `${line} scaleX(1)`, opacity: 1, offset: 0.75 }, { transform: `${line} scale(1, 0)`, opacity: 0 }], 520 - i * 60, i * beat + 20, "linear");
      later(i * beat + 60, () => burst(v.x + (ax + bx) / 2, v.y + (ay + by) / 2, "steel", 6));
    });
    const land = beat * 3 + 90;
    later(land, () => {
      v.cut([["0 0, 100% 0, 100% 25%, 0 25%", 90, -170, 24], ["0 25%, 100% 25%, 0 75%", -170, 30, -46], ["100% 25%, 100% 75%, 0 75%", 170, 60, 46], ["0 75%, 100% 75%, 100% 100%, 0 100%", -60, 230, -20]]);
      burst(v.x, v.y, "steel", 24);
    });
    return land;
  },
  // Anchor: dropped from the ship above. It takes the card with it, straight to the bottom.
  7: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 1.5;
    const land = 360;
    const total = 1150;
    const start = -v.y - size * 0.6;
    const y = (ms: number) => (ms < land ? mix(start, -H / 2, slowIn(part(ms, 0, land))) : -H / 2 + H * 0.12 * part(ms, land, land + 60) + (innerHeight * 1.05 - v.r.top) * slowIn(part(ms, land + 260, total)));
    const ring = (94 / 120) * size; // from the crown up to the ring the chain hangs on
    const chain = spawn("chain", v.x - 9, 0, total + 40);
    chain.animate(film(total, (ms) => ({ clipPath: `inset(0 0 ${Math.max(0, innerHeight - Math.max(0, v.y + y(ms) - ring))}px 0)` })), { duration: total, fill: "both" });
    show("strike", art.weapon(7), v.x, v.y, size, film(total, (ms) => ({ transform: pose(size, ANCHOR_CROWN, 0, y(ms), 180 + Math.sin(ms / 60) * 4 * (1 - part(ms, 200, land))) })), total, 0, "linear");
    later(land, () => {
      burst(v.x, v.r.top, "steel", 22);
      crackScreen(v.x, v.r.top + H * 0.15);
      pulse(document.body, "quake", 520);
      v.el.style.transformOrigin = "50% 0";
      v.end(film(total - land, (t) => ({ transform: `translateY(${y(t + land) + H / 2}px) scale(${mix(1, 1.08, part(t, 0, 60))}, ${mix(1, 0.88, part(t, 0, 60))})` })), total - land, "linear");
      for (let i = 0; i < 4; i++) later(330 + i * 90, () => burst(v.x + (Math.random() - 0.5) * w, Math.min(innerHeight - 20, v.r.bottom + i * 40), "water", 9));
    });
    return land;
  },
  // Blunderbuss: one deafening bang. The card is full of holes and halfway down the corridor.
  8: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 1.35;
    const m = v.x < innerWidth / 2 ? 1 : -1;
    const [mx, my] = [m * w * 0.42, H * 0.36];
    const aim = (Math.atan2(-mx, my) * 180) / Math.PI;
    const land = 380;
    show("strike", art.weapon(8), v.x, v.y, size, film(900, (ms) => {
      const kick = slowOut(part(ms, land, land + 60)) * (1 - slowOut(part(ms, land + 60, land + 330)));
      const come = 1 - slowOut(part(ms, 0, 220));
      return { transform: pose(size, MUZZLE, mx + m * (come * w + kick * 50), my + come * H * 0.8 + kick * 55, aim + m * (kick * 26 + come * 40)), opacity: Math.min(part(ms, 0, 60), 1 - part(ms, 760, 900)) };
    }), 900, 0, "linear");
    later(land, () => {
      flash("white");
      show("starburst", "", v.x + mx, v.y + my, w * 0.9, [{ transform: "scale(.2)" }, { transform: "scale(1.1) rotate(20deg)", opacity: 1, offset: 0.3 }, { transform: "scale(1.3)", opacity: 0 }], 260);
      dust(v.x + mx, v.y + my, w, 14);
      burst(v.x, v.y, "ember", 26);
      pulse(document.body, "quake", 520);
      [[30, 28], [56, 20], [72, 38], [44, 44], [24, 56], [64, 60], [48, 70], [78, 74], [34, 80]].forEach(([x, y]) => v.mark("hole", x, y, 0));
      const [dx, dy] = [innerWidth / 2 - v.x, innerHeight * 0.47 - v.y];
      v.end(film(950, (ms) => {
        const t = slowOut(part(ms, 220, 950));
        return { transform: `translate(${dx * t - m * 18 * part(ms, 0, 40)}px, ${dy * t - 14 * part(ms, 0, 40)}px) rotate(${-m * 540 * t}deg) scale(${mix(1, 0.03, t)})` };
      }), 950, "linear");
    });
    return land;
  },
  // Cannon: rolls up, the fuse burns down, and the ball goes straight through.
  9: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 1.25;
    const m = v.x < innerWidth / 2 ? 1 : -1;
    const base = Math.min(H * 0.62, innerHeight - v.y - size * 0.4);
    const [mx, my] = [m * w * 0.34, base - size * 0.32];
    const aim = (Math.atan2(-mx, my) * 180) / Math.PI;
    const fire = 470;
    const land = 540;
    show("strike", art.weapon(9), v.x, v.y, size, film(1100, (ms) => {
      const roll = 1 - slowOut(part(ms, 0, 280));
      const kick = slowOut(part(ms, fire, fire + 70)) * (1 - slowOut(part(ms, fire + 70, fire + 400)));
      return { transform: pose(size, MUZZLE, mx + m * (roll * w * 1.3 + kick * 40), my + kick * 60, aim + Math.sin(ms / 20) * 2 * part(ms, 300, fire) * (1 - part(ms, fire - 10, fire))), opacity: Math.min(part(ms, 0, 80), 1 - part(ms, 950, 1100)) };
    }), 1100, 0, "linear");
    [320, 380, 430].forEach((ms) => later(ms, () => burst(v.x + mx + m * 6, v.y + my + size * 0.75, "ember", 5)));
    later(fire, () => {
      flash("red");
      dust(v.x + mx, v.y + my, w * 1.1, 14);
      show("cannonball", "", v.x, v.y, w * 0.3, film(170, (ms) => { const t = part(ms, 0, 70); return { transform: `translate(${mix(mx, -mx * 0.6, part(ms, 0, 170))}px, ${mix(my, -my * 0.4, part(ms, 0, 170))}px) scale(${mix(1, 1.25, t)})`, opacity: 1 - part(ms, 140, 170) }; }), 170, 0, "linear");
    });
    later(land, () => {
      crackScreen(v.x, v.y);
      burst(v.x, v.y, "ember", 34);
      burst(v.x, v.y, "wood", 14);
      pulse(document.body, "quake", 520);
      v.cut([["0 0, 52% 0, 46% 34%, 30% 44%, 0 38%", -190, -190, -70], ["52% 0, 100% 0, 100% 30%, 68% 42%, 46% 34%", 190, -200, 80], ["100% 30%, 100% 78%, 70% 62%, 68% 42%", 250, 30, 120], ["100% 78%, 100% 100%, 48% 100%, 52% 68%, 70% 62%", 150, 220, 50], ["48% 100%, 0 100%, 0 74%, 32% 60%, 52% 68%", -150, 220, -60], ["0 74%, 0 38%, 30% 44%, 32% 60%", -250, 20, -110]]);
    });
    return land;
  },
  // Trident: a thrust from below, and the whole sea comes up after it.
  10: (v) => {
    const w = v.r.width;
    const H = v.r.height;
    const size = w * 1.9;
    const land = 400;
    show("strike", art.weapon(10), v.x, v.y, size, film(1000, (ms) => {
      const wind = Math.sin(part(ms, 0, 280) * Math.PI) * 30;
      const y = mix(H * 0.95, 0, slowIn(part(ms, 240, land))) + wind;
      const lift = H * 0.5 * slowOut(part(ms, land + 60, land + 400));
      return { transform: pose(size, TRIDENT_TIP, 0, y - lift, 0), opacity: Math.min(part(ms, 0, 100), 1 - part(ms, 760, 1000)) };
    }), 1000, 0, "linear");
    later(land, () => {
      flash("storm");
      pulse(document.body, "quake", 520);
      [-17, 0, 17].forEach((x) => v.mark("stab", 50 + x, 50, 90));
      burst(v.x, v.y, "water", 40);
      burst(v.x, v.y, "gold", 14);
      for (let i = 0; i < 11; i++) {
        const tall = H * (1.1 - Math.abs(i - 5) * 0.12) + Math.random() * 60;
        show("blaze geyser", "<i></i><i></i>", v.x + (i - 5) * w * 0.2, v.r.bottom + 30 - tall / 2, tall, [{ transform: "translateY(50%) scale(.7, 0)", opacity: 1 }, { transform: "scale(1, 1.1)", opacity: 0.9, offset: 0.35 }, { transform: "translateY(30%) scale(.8, .3)", opacity: 0 }], 900, 40 + Math.abs(i - 5) * 40);
      }
      v.end(film(1000, (ms) => {
        const up = slowOut(part(ms, 60, 420));
        const t = part(ms, 380, 1000);
        return { transform: `translate(${Math.sin(ms / 80) * 34 * part(ms, 200, 500)}px, ${-H * 0.5 * up - innerHeight * slowIn(t)}px) rotate(${1080 * slowIn(part(ms, 60, 1000))}deg) scale(${mix(1, 0.35, t)})` };
      }), 1000, "linear");
    });
    return land;
  },
};
