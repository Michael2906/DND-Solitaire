// All artwork is drawn here as inline SVG, sized from each card's value.
// Colours come from CSS variables, so the stylesheet decides the palette.

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Eye layouts by count: [x, y, radius], relative to the monster's face centre. */
const EYES: Record<number, [number, number, number][]> = {
  1: [[0, 0, 11]],
  2: [[-12, 0, 8.5], [12, 0, 8.5]],
  3: [[-14, 2, 7.5], [14, 2, 7.5], [0, -11, 6.5]],
  4: [[-15, 3, 7], [15, 3, 7], [-7, -10, 5.5], [7, -10, 5.5]],
  5: [[-18, 2, 6.5], [18, 2, 6.5], [0, -1, 8], [-10, -13, 5], [10, -13, 5]],
  7: [[-20, 3, 6], [20, 3, 6], [0, 0, 9], [-12, -11, 5.5], [12, -11, 5.5], [-24, -9, 3.5], [24, -9, 3.5]],
};

/** A bad guy. Higher value = bigger body, more eyes, more teeth, longer horns. */
export function monster(value: number, suit: "♠" | "♣" | "boss"): string {
  const boss = suit === "boss";
  const s = boss ? 47 : 27 + value * 1.35;
  const cy = 66;
  const eyes = EYES[boss ? 7 : value <= 3 ? 1 : value <= 7 ? 2 : value <= 10 ? 3 : value <= 12 ? 4 : 5];
  const horn = boss ? 30 : value >= 5 ? 4 + value * 1.3 : 0;
  const top = cy - s;

  const horns = [-1, 1]
    .map((d) => {
      if (!horn) return `<circle class="m-body" cx="${60 + d * s * 0.62}" cy="${r1(top + s * 0.32)}" r="6"/>`;
      const x = 60 + d * s * 0.5;
      const y = top + s * 0.28;
      const main = `<path class="m-horn" d="M${r1(x - d * 6)} ${r1(y)} Q${r1(x + d * horn * 0.7)} ${r1(y - 2)} ${r1(x + d * horn * 0.55)} ${r1(y - horn)} Q${r1(x + d * horn * 1.25)} ${r1(y + 2)} ${r1(x + d * 7)} ${r1(y + 10)}Z"/>`;
      const low = value >= 11 ? `<path class="m-horn" d="M${r1(60 + d * s * 0.85)} ${cy - 6} l${d * 15} -7 l${d * -10} 15Z"/>` : "";
      return main + low;
    })
    .join("");

  // Spades are ragged ghosts, clubs are squat swamp things.
  const l = 60 - s * 0.92;
  const r = 60 + s * 0.92;
  const b = Math.min(114, cy + s * 0.92);
  const w = (r - l) / 6;
  const hem =
    suit === "♣"
      ? `Q${r1(r)} ${r1(b)} ${r1(r - w)} ${r1(b)} h${r1(-w)} q${r1(-w / 2)} -7 ${r1(-w)} -7 t${r1(-w)} 7 h${r1(-w)} Q${r1(l)} ${r1(b)} ${r1(l)} ${cy}`
      : `L${r1(r)} ${r1(b)} ${[1, 2, 3, 4, 5, 6].map((i) => `L${r1(r - w * i + w / 2)} ${r1(b - 9)} L${r1(r - w * i)} ${r1(b)}`).join(" ")} L${r1(l)} ${cy}`;
  const body = `<path class="m-body" d="M${r1(l)} ${cy} C${r1(l)} ${r1(top + 4)} ${r1(60 - s * 0.5)} ${r1(top)} 60 ${r1(top)} S${r1(r)} ${r1(top + 4)} ${r1(r)} ${cy} ${hem}Z"/>
    <path class="m-shine" d="M${r1(l + 6)} ${cy - 2} C${r1(l + 6)} ${r1(top + 14)} ${r1(60 - s * 0.4)} ${r1(top + 6)} 58 ${r1(top + 5)} C${r1(60 - s * 0.35)} ${r1(top + 16)} ${r1(l + 14)} ${r1(top + 24)} ${r1(l + 6)} ${cy - 2}Z"/>`;

  const k = s / 40;
  const eyeSvg = eyes
    .map(
      ([x, y, rad], i) => `<g class="m-eye" style="--b:${(i * 0.13 + value * 0.37).toFixed(2)}s">
      <circle class="m-white" cx="${r1(60 + x * k)}" cy="${r1(cy - 8 * k + y * k)}" r="${r1(rad * k)}"/>
      <g class="pupil"><circle class="m-pupil" cx="${r1(60 + x * k)}" cy="${r1(cy - 8 * k + y * k)}" r="${r1(rad * k * 0.5)}"/></g></g>`,
    )
    .join("");

  const teeth = boss ? 11 : 3 + Math.floor(value / 2);
  const mw = s * (0.7 + value * 0.045);
  const mx = 60 - mw / 2;
  const my = cy + s * 0.26;
  const mh = 5 + value * 0.95;
  const tw = mw / teeth;
  const mouth = `<path class="m-mouth" d="M${r1(mx)} ${r1(my)} H${r1(mx + mw)} Q60 ${r1(my + mh * 2)} ${r1(mx)} ${r1(my)}Z"/>
    <path class="m-teeth" d="M${r1(mx)} ${r1(my)} ${Array.from({ length: teeth }, (_, i) => `l${r1(tw / 2)} ${r1(mh * (0.45 + 0.2 * Math.sin((i / (teeth - 1)) * Math.PI)))} l${r1(tw / 2)} ${r1(-mh * (0.45 + 0.2 * Math.sin((i / (teeth - 1)) * Math.PI)))}`).join(" ")}Z"/>`;

  const crown =
    boss || value === 13 || value === 12
      ? `<path class="m-crown" d="M44 ${r1(top + 7)} l-4 -17 l11 8 l9 -13 l9 13 l11 -8 l-4 17Z"/>`
      : "";
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art monster ${boss ? "boss" : ""}"><g class="m-bob">${horns}${body}${crown}${eyeSvg}${mouth}</g></svg>`;
}

/** A weapon: dagger, axe, hammer, sword or flaming greatsword, by power. */
export function weapon(value: number): string {
  const haft = `<rect class="w-grip" x="56.5" y="30" width="7" height="80" rx="3"/>`;
  const shapes =
    value <= 3
      ? `<path class="w-blade" d="M60 20 L69 42 L66 76 H54 L51 42Z"/><path class="w-edge" d="M60 20 L60 76 H54 L51 42Z"/><rect class="w-gold" x="42" y="75" width="36" height="7" rx="3"/><rect class="w-grip" x="55" y="82" width="10" height="20" rx="3"/><circle class="w-gold" cx="60" cy="105" r="6"/>`
      : value <= 5
        ? `${haft}<path class="w-blade" d="M62 20 C86 10 102 36 92 64 C84 50 74 48 62 50Z"/><path class="w-edge" d="M92 64 C102 36 86 10 74 14 C90 26 92 46 86 56Z"/><path class="w-blade" d="M58 26 L38 35 L58 46Z"/><rect class="w-gold" x="54" y="18" width="12" height="36" rx="3"/>`
        : value <= 7
          ? `${haft}<rect class="w-blade" x="30" y="16" width="60" height="34" rx="5"/><rect class="w-edge" x="30" y="16" width="60" height="11" rx="5"/><rect class="w-gold" x="26" y="13" width="11" height="40" rx="4"/><rect class="w-gold" x="83" y="13" width="11" height="40" rx="4"/>`
          : value <= 9
            ? `<path class="w-blade" d="M60 4 L69 18 L67 80 H53 L51 18Z"/><path class="w-edge" d="M60 4 L60 80 H53 L51 18Z"/><path class="w-gold" d="M36 74 Q60 86 84 74 L86 82 Q60 94 34 82Z"/><rect class="w-grip" x="55" y="87" width="10" height="18" rx="3"/><circle class="w-gold" cx="60" cy="109" r="6"/>`
            : `<path class="w-flame" d="M60 0 C76 14 68 22 78 32 C72 40 82 50 74 60 C80 70 72 76 74 84 H46 C48 76 40 70 46 60 C38 50 48 40 42 32 C52 22 44 14 60 0Z"/><path class="w-blade" d="M60 6 L72 22 L69 82 H51 L48 22Z"/><path class="w-edge" d="M60 6 L60 82 H51 L48 22Z"/><path class="w-rune" d="M60 28 l5 7 l-5 7 l-5 -7Z M60 48 v16 M55 53 l10 6"/><path class="w-gold" d="M30 72 L44 80 H76 L90 72 L84 90 H36Z"/><rect class="w-grip" x="54" y="90" width="12" height="16" rx="3"/><circle class="w-gold" cx="60" cy="111" r="7"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art weapon-art"><g class="w-tilt">${shapes}</g></svg>`;
}

/** A flask, filled to match how much it heals. */
export function potion(value: number): string {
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

/** The joker's true face: a treasure chest with teeth. */
export function chest(): string {
  const teeth = (y: number, dir: number) => `<path class="m-teeth" d="M24 ${y} ${Array.from({ length: 8 }, () => `l4.5 ${9 * dir} l4.5 ${-9 * dir}`).join(" ")}Z"/>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art chest-art">
    <rect class="c-dark" x="20" y="46" width="80" height="34"/>
    <g class="c-lid"><path class="c-wood" d="M18 50 V40 Q18 18 40 18 H80 Q102 18 102 40 V50Z"/><path class="c-band" d="M34 50 V20 h9 V50Z M77 50 V20 h9 V50Z"/>${teeth(50, 1)}
      <g class="m-eye"><circle class="m-white" cx="60" cy="35" r="9"/><g class="pupil"><circle class="m-pupil" cx="60" cy="35" r="4.5"/></g></g></g>
    <path class="c-tongue" d="M50 74 H70 V96 Q70 108 60 108 T50 96Z"/>
    <path class="c-wood" d="M18 74 H102 V100 Q102 106 96 106 H24 Q18 106 18 100Z"/><path class="c-band" d="M34 74 h9 V106 h-9Z M77 74 h9 V106 h-9Z"/>${teeth(74, -1)}
    <path class="c-tongue" d="M51 72 H69 V94 Q69 104 60 104 T51 94Z"/></svg>`;
}

export function fist(): string {
  return `<svg viewBox="0 0 120 120" aria-hidden="true" class="art fist-art"><path class="f-skin" d="M26 52 Q26 42 36 42 Q38 30 50 34 Q58 26 67 34 Q78 28 83 40 Q96 40 94 56 L92 74 Q90 88 78 90 V108 H42 V90 Q28 82 26 66Z"/><path class="f-line" d="M50 36 V56 M67 36 V56 M83 42 V58 M28 64 Q46 56 62 62 Q70 68 60 74 H42"/></svg>`;
}

/** Flat d20 outline, used on card backs and the health badge. */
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
