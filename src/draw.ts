// Shorthand for drawing creatures on a 120 x 120 grid.

export const p = (d: string, fill: string, cls = "") => `<path class="o ${cls}" fill="${fill}" d="${d}"/>`;
export const line = (d: string, color = "#0a0610", width = 3) => `<path class="ln" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
export const c = (x: number, y: number, r: number, fill: string, cls = "o") => `<circle class="${cls}" fill="${fill}" cx="${x}" cy="${y}" r="${r}"/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, cls = "o") => `<ellipse class="${cls}" fill="${fill}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
export const eye = (x: number, y: number, r: number, white = "#fff8df", pupil = "#14060c") =>
  `<g class="m-eye" style="--b:${((x * 0.07) % 3).toFixed(2)}s"><circle class="o" fill="${white}" cx="${x}" cy="${y}" r="${r}"/><g class="pupil"><circle fill="${pupil}" cx="${x}" cy="${y}" r="${(r * 0.46).toFixed(1)}"/></g></g>`;
/** A cat-slit eye. */
export const slit = (x: number, y: number, r: number, white = "#ffd84a") =>
  `<g class="m-eye" style="--b:${((x * 0.05) % 3).toFixed(2)}s"><circle class="o" fill="${white}" cx="${x}" cy="${y}" r="${r}"/><g class="pupil"><ellipse fill="#14060c" cx="${x}" cy="${y}" rx="${(r * 0.24).toFixed(1)}" ry="${(r * 0.82).toFixed(1)}"/></g></g>`;
export const glow = (x: number, y: number, r: number, color: string) => `<circle class="m-glow" fill="${color}" style="color:${color}" cx="${x}" cy="${y}" r="${r}"/>`;
export const teeth = (x: number, y: number, width: number, n: number, h: number, fill = "#fff8df") =>
  `<path fill="${fill}" d="M${x} ${y} ${`l${(width / n / 2).toFixed(2)} ${h} l${(width / n / 2).toFixed(2)} ${-h} `.repeat(n)}Z"/>`;
/** Draw it, and its mirror image. */
export const both = (html: string) => `${html}<g transform="matrix(-1 0 0 1 120 0)">${html}</g>`;
/** A moving part, swinging around a point. */
export const part = (motion: "flap" | "wag" | "wave" | "chatter" | "chomp" | "sway" | "wiggle" | "jelly" | "scream", x: number, y: number, html: string, delay = 0) =>
  `<g class="mv-${motion}" style="transform-origin:${x}px ${y}px;--b:${delay}s">${html}</g>`;
