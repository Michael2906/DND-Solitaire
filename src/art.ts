// All artwork is drawn here as inline SVG, sized from each card's value.
// Colours come from CSS variables, so the stylesheet decides the palette.

import type { DamageType, PackId, Rank } from "./game";
import * as castle from "./monsters";
import * as sunken from "./sunken-art";

const r1 = (n: number) => Math.round(n * 10) / 10;

const WEAPON_NAMES: Record<number, string> = { 2: "Dagger", 3: "Whip", 4: "Spear", 5: "Axe", 6: "Bow", 7: "Warhammer", 8: "Storm staff", 9: "Longsword", 10: "Greatsword" };

const HAFT = `<rect class="w-grip" x="56.5" y="30" width="7" height="82" rx="3"/><path class="w-wrap" d="M56 88 l8 5 M56 96 l8 5 M56 104 l8 5"/>`;
/** All drawn pointing straight up, so attacks can aim them. */
const WEAPONS: Record<number, string> = {
  2: `<path class="w-blade" d="M60 18 L70 42 L66 76 H54 L50 42Z"/><path class="w-edge" d="M60 18 L60 76 H54 L50 42Z"/><path class="w-line" d="M60 34 V70"/><path class="w-gold" d="M38 78 Q60 68 82 78 L79 86 Q60 78 41 86Z"/><rect class="w-grip" x="55" y="83" width="10" height="20" rx="3"/><path class="w-wrap" d="M55 88 l10 4 M55 95 l10 4"/><circle class="w-gem" cx="60" cy="107" r="6"/>`,
  3: `<path class="w-lash" d="M60 84 C60 60 92 66 92 44 C92 20 40 16 36 40 C32 62 78 62 76 44 C74 32 52 32 54 44"/><path class="w-lash thin" d="M54 44 C55 50 62 50 64 46"/><rect class="w-grip" x="54" y="80" width="12" height="32" rx="5"/><path class="w-wrap" d="M54 88 l12 5 M54 96 l12 5"/><rect class="w-gold" x="52" y="76" width="16" height="7" rx="3"/><circle class="w-gold" cx="60" cy="113" r="5"/>`,
  4: `<rect class="w-grip" x="57" y="34" width="6" height="84" rx="3"/><path class="w-tassel" d="M57 40 Q44 50 48 64 Q54 56 58 46Z M63 40 Q76 50 72 64 Q66 56 62 46Z"/><path class="w-blade" d="M60 0 L72 22 L64 38 H56 L48 22Z"/><path class="w-edge" d="M60 0 V38 H56 L48 22Z"/><rect class="w-gold" x="54" y="36" width="12" height="7" rx="2"/><path class="w-wrap" d="M57 76 l6 4 M57 84 l6 4 M57 92 l6 4"/>`,
  5: `${HAFT}<path class="w-blade" d="M62 20 C86 8 104 34 94 66 C86 52 74 48 62 50Z"/><path class="w-edge" d="M94 66 C104 34 88 10 74 14 C92 26 94 46 88 56Z"/><path class="w-blade" d="M58 26 L36 35 L58 46Z"/><rect class="w-gold" x="54" y="16" width="12" height="38" rx="3"/><circle class="w-gem" cx="60" cy="35" r="4"/>`,
  6: `<path class="w-string" d="M44 8 L78 60 L44 112"/><path class="w-bow" d="M44 8 Q58 14 52 34 Q36 60 52 86 Q58 106 44 112"/><path class="w-gold" d="M41 50 h9 v20 h-9Z"/><g class="w-nock"><path class="w-shaft" d="M22 60 H80"/><path class="w-edge" d="M8 60 L24 52 V68Z"/><path class="w-tassel" d="M72 60 l10 -8 h8 l-8 8 l8 8 h-8Z"/></g>`,
  7: `${HAFT}<rect class="w-blade" x="28" y="14" width="64" height="38" rx="5"/><rect class="w-edge" x="28" y="14" width="64" height="12" rx="5"/><rect class="w-gold" x="23" y="11" width="12" height="44" rx="4"/><rect class="w-gold" x="85" y="11" width="12" height="44" rx="4"/><path class="w-rune" d="M60 27 l7 8 l-7 8 l-7 -8Z"/>`,
  8: `<rect class="w-grip" x="56.5" y="40" width="7" height="78" rx="3"/><path class="w-gold" d="M60 48 C36 44 34 18 46 6 C42 24 48 36 60 38 C72 36 78 24 74 6 C86 18 84 44 60 48Z"/><circle class="w-orb" cx="60" cy="20" r="12"/><path class="w-spark" d="M60 10 l-5 9 h7 l-4 10 M40 2 l-4 6 h5 l-3 6 M82 0 l-4 6 h5 l-3 6"/><path class="w-wrap" d="M56 70 l8 5 M56 78 l8 5 M56 86 l8 5"/>`,
  9: `<path class="w-blade" d="M60 2 L69 16 L67 80 H53 L51 16Z"/><path class="w-edge" d="M60 2 L60 80 H53 L51 16Z"/><path class="w-line" d="M60 18 V74"/><path class="w-gold" d="M34 72 Q60 86 86 72 L90 82 Q60 96 30 82Z"/><circle class="w-gem" cx="60" cy="83" r="4"/><rect class="w-grip" x="55" y="88" width="10" height="18" rx="3"/><path class="w-wrap" d="M55 92 l10 4 M55 98 l10 4"/><circle class="w-gold" cx="60" cy="110" r="6"/>`,
  10: `<path class="w-flame" d="M60 -6 C80 12 70 22 82 32 C74 42 86 52 77 62 C84 72 74 78 77 86 H43 C46 78 36 72 43 62 C34 52 46 42 38 32 C50 22 40 12 60 -6Z"/><path class="w-flame two" d="M60 0 C72 14 66 24 75 34 C70 42 78 52 71 62 C76 72 69 78 70 86 H50 C51 78 44 72 49 62 C42 52 50 42 45 34 C54 24 48 14 60 0Z"/><path class="w-blade" d="M60 6 L72 22 L69 82 H51 L48 22Z"/><path class="w-edge" d="M60 6 L60 82 H51 L48 22Z"/><path class="w-rune" d="M60 28 l5 7 l-5 7 l-5 -7Z M60 48 v16 M55 53 l10 6"/><path class="w-gold" d="M28 70 L44 80 H76 L92 70 L85 91 H35Z"/><circle class="w-gem" cx="60" cy="85" r="5"/><rect class="w-grip" x="54" y="91" width="12" height="16" rx="3"/><circle class="w-gold" cx="60" cy="112" r="7"/>`,
};

/** How each stronghold looks: [name, drawing] for every monster and weapon, its BBEG, and what its mimics really are. */
interface Look {
  "♠": Record<Rank, [string, string]>;
  "♣": Record<Rank, [string, string]>;
  weapons: Record<number, [string, string]>;
  bbeg: string;
  disguise: string;
}
const LOOKS: Record<PackId, Look> = {
  castle: { "♠": castle.SPADES, "♣": castle.CLUBS, weapons: Object.fromEntries(Object.entries(WEAPONS).map(([v, svg]) => [v, [WEAPON_NAMES[+v], svg]])), bbeg: castle.BBEG, disguise: chestParts() },
  sunken: { "♠": sunken.SPADES, "♣": sunken.CLUBS, weapons: sunken.WEAPONS, bbeg: sunken.BBEG, disguise: sunken.DISGUISE },
};
/** The stronghold being drawn. Everything below uses it unless told otherwise. */
let current: PackId = "castle";
export const dress = (pack: PackId): void => void (current = pack);

export const monsterName = (suit: "♠" | "♣", rank: Rank): string => LOOKS[current][suit][rank][0];
export const monster = (suit: "♠" | "♣", rank: Rank, pack = current): string => `<svg viewBox="0 0 120 120" aria-hidden="true" class="art monster"><g class="m-bob">${LOOKS[pack][suit][rank][1]}</g></svg>`;
export const bbeg = (pack = current): string => `<svg viewBox="0 0 120 120" aria-hidden="true" class="art monster boss">${LOOKS[pack].bbeg}</svg>`;

const TYPE_ICONS: Record<DamageType, string> = {
  slashing: `<path d="M3 17 C7 13 12 8 17 2 C17 10 12 16 3 17Z"/>`,
  piercing: `<path d="M18 2 L15 11 L12.5 9.5 L4 18 L2 16 L10.5 7.5 L9 5Z"/>`,
  bludgeoning: `<path d="M3 2 H17 V10 H12 V18 H8 V10 H3Z"/>`,
  holy: `<path d="M10 0 L12.4 7.6 L20 10 L12.4 12.4 L10 20 L7.6 12.4 L0 10 L7.6 7.6Z"/>`,
};

/** A small mark for a damage type. Always shown beside its name. */
export function typeIcon(type: DamageType): string {
  return `<svg viewBox="0 0 20 20" aria-hidden="true" class="type-icon">${TYPE_ICONS[type]}</svg>`;
}

/** The weapon for a diamond's value, 2 to 10. */
export const weaponName = (value: number): string => LOOKS[current].weapons[value][0];
export function weapon(value: number, pack = current): string {
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art weapon-art ${pack} wp${value}"><g class="w-tilt">${LOOKS[pack].weapons[value][1]}</g></svg>`;
}

/** A flask, filled to match how much it heals. */
export function potion(heals: number): string {
  const value = Math.min(10, heals); // the flask only gets so full
  const R = 33;
  const cy = 72;
  const y = cy + R - 2 - (value / 10) * (2 * R - 9);
  const x = Math.sqrt(Math.max(0, R * R - (y - cy) ** 2));
  const a = r1(60 - x);
  const b = r1(60 + x);
  const liquid = `M${a} ${r1(y)} Q${r1(60 - x / 2)} ${r1(y - 5)} 60 ${r1(y)} T${b} ${r1(y)} A${R} ${R} 0 ${y < cy ? 1 : 0} 1 ${a} ${r1(y)}Z`;
  const bubbles = Array.from({ length: 3 + Math.floor(value / 2) }, (_, i) => {
    const bx = 60 + Math.sin(i * 2.4) * x * 0.6;
    return `<circle class="p-bubble" style="--b:${(i * 0.41).toFixed(2)}s" cx="${r1(bx)}" cy="98" r="${r1(1.6 + (i % 3))}"/>`;
  }).join("");
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art potion-art"><g class="p-sway">
    <path class="p-glass" d="M50 20 H70 V42 A36 36 0 1 1 50 42Z"/><path class="p-liquid" d="${liquid}"/>${bubbles}
    <path class="p-glint" d="M36 62 A28 28 0 0 1 50 47"/><rect class="p-cork" x="48" y="8" width="24" height="15" rx="4"/><rect class="p-lip" x="45" y="20" width="30" height="7" rx="3.5"/></g></svg>`;
}

/** The joker's true face. */
export const chest = (): string => `<svg viewBox="0 0 120 120" aria-hidden="true" class="art chest-art">${LOOKS[current].disguise}</svg>`;

/** In the castle: a treasure chest with teeth. */
function chestParts(): string {
  const teeth = (y: number, dir: number) => `<path class="m-teeth" d="M24 ${y} ${Array.from({ length: 8 }, () => `l4.5 ${9 * dir} l4.5 ${-9 * dir}`).join(" ")}Z"/>`;
  return `<rect class="c-dark" x="20" y="46" width="80" height="34"/>
    <g class="c-lid"><path class="c-wood" d="M18 50 V40 Q18 18 40 18 H80 Q102 18 102 40 V50Z"/><path class="c-band" d="M34 50 V20 h9 V50Z M77 50 V20 h9 V50Z"/>${teeth(50, 1)}
      <g class="m-eye"><circle class="m-white" cx="60" cy="35" r="9"/><g class="pupil"><circle class="m-pupil" cx="60" cy="35" r="4.5"/></g></g></g>
    <path class="c-tongue" d="M50 74 H70 V96 Q70 108 60 108 T50 96Z"/>
    <path class="c-wood" d="M18 74 H102 V100 Q102 106 96 106 H24 Q18 106 18 100Z"/><path class="c-band" d="M34 74 h9 V106 h-9Z M77 74 h9 V106 h-9Z"/>${teeth(74, -1)}
    <path class="c-tongue" d="M51 72 H69 V94 Q69 104 60 104 T51 94Z"/>`;
}

export function fist(): string {
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art fist-art"><path class="f-skin" d="M26 52 Q26 42 36 42 Q38 30 50 34 Q58 26 67 34 Q78 28 83 40 Q96 40 94 56 L92 74 Q90 88 78 90 V108 H42 V90 Q28 82 26 66Z"/><path class="f-line" d="M50 36 V56 M67 36 V56 M83 42 V58 M28 64 Q46 56 62 62 Q70 68 60 74 H42"/></svg>`;
}

/** Flat d20 outline, used on card backs and the health badge. */
/** Stands for a weapon's ability. */
export function spark(): string {
  return `<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 6 Q66 50 112 60 Q66 70 60 114 Q54 70 8 60 Q54 50 60 6Z" fill="#e3ccff" stroke="#14020a" stroke-width="5" stroke-linejoin="round"/></svg>`;
}

export function d20(): string {
  return `<svg viewBox="0 0 100 100" aria-hidden="true" class="d20-flat"><path d="M50 4 L90 27 V73 L50 96 L10 73 V27Z"/><path d="M50 24 L74 66 H26Z M50 4 V24 M10 27 L50 24 L90 27 M10 27 L26 66 L10 73 M90 27 L74 66 L90 73 M26 66 L50 96 L74 66"/></svg>`;
}

/** A real icosahedron: 20 clipped triangles placed in 3D with matrix3d. */
export function d20Solid(edge: number): string {
  const p = (1 + Math.sqrt(5)) / 2;
  type V = [number, number, number];
  const k = edge / 2;
  const v = ([[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]] as V[]).map((q) => q.map((n) => n * k) as V);
  const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const numbers = [20, 8, 14, 2, 12, 16, 10, 18, 5, 6, 1, 13, 7, 19, 9, 11, 3, 15, 4, 17];
  const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const h = (edge * Math.sqrt(3)) / 2;
  return faces
    .map(([a, b, c], i) => {
      const apex = v[a];
      let left = v[b];
      let right = v[c];
      const axes = (): [V, V, V] => {
        const u = sub(right, left).map((n) => n / edge) as V;
        const mid = left.map((n, j) => (n + right[j]) / 2) as V;
        const d = sub(mid, apex).map((n) => n / h) as V;
        return [u, d, cross(u, d)];
      };
      let [u, d, n] = axes();
      const centre = apex.map((q, j) => q + left[j] + right[j]) as V;
      if (n[0] * centre[0] + n[1] * centre[1] + n[2] * centre[2] < 0) {
        [left, right] = [right, left];
        [u, d, n] = axes();
      }
      const o = apex.map((q, j) => q - (u[j] * edge) / 2) as V;
      const m = [...u, 0, ...d, 0, ...n, 0, ...o, 1].map((q) => q.toFixed(4)).join(",");
      return `<i style="width:${edge}px;height:${h.toFixed(2)}px;transform:matrix3d(${m});--f:${((n[1] * -0.5 + 0.5) * 100).toFixed(0)}%"><b>${numbers[i]}</b></i>`;
    })
    .join("");
}
