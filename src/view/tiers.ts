// Tier look. One table decides how every unit of a tier is drawn and how hard its attacks land on screen,
// so units added in later stages inherit the hierarchy without extra work. Rules: docs/GUIDE.md.
import { hex, type Ctx } from '../art/pixel';

export interface TierLook {
  /** sprite scale on the board */ scale: number;
  /** idle float above the plate (board px) */ hover: number;
  /** base plate half-width */ plate: number;
  /** rim colour baked around the sprite outline ('' = none) */ rim: string;
  /** aura glow radius behind the sprite (0 = none) */ aura: number;
  /** god rays behind the sprite (0 = none) */ rays: number;
  halo: boolean; wings: boolean; orbs: number; flames: boolean;
  /** ambient sparks per second per cell */ ambient: number;
  /** damage number pixel scale */ digits: number;
  /** screen shake on impact */ shake: number;
  /** hit-stop on impact in seconds (rate limited) */ stop: number;
}

export const TIER_LOOK: TierLook[] = [
  { scale: 0.86, hover: 0, plate: 8, rim: '', aura: 0, rays: 0, halo: false, wings: false, orbs: 0, flames: false, ambient: 0, digits: 1, shake: 0, stop: 0 },
  { scale: 1, hover: 0, plate: 9.5, rim: '', aura: 0, rays: 0, halo: false, wings: false, orbs: 0, flames: false, ambient: 0, digits: 1, shake: 0, stop: 0 },
  { scale: 1.14, hover: 0.8, plate: 10.5, rim: '#d8c2ff', aura: 12, rays: 0, halo: false, wings: false, orbs: 0, flames: false, ambient: 1.5, digits: 1, shake: 0, stop: 0 },
  { scale: 1.3, hover: 1.5, plate: 11.5, rim: '#ffe08a', aura: 16, rays: 8, halo: true, wings: false, orbs: 0, flames: false, ambient: 3.5, digits: 2, shake: 0.9, stop: 0 },
  { scale: 1.46, hover: 2.5, plate: 12.5, rim: '#ffb8cf', aura: 20, rays: 12, halo: true, wings: true, orbs: 3, flames: true, ambient: 7, digits: 2, shake: 1.8, stop: 0.035 },
];

const TAU = Math.PI * 2;

/** Rainbow colour for mythic effects. */
export function hue(h: number): string { return 'hsl(' + Math.round(((h % 360) + 360) % 360) + ',100%,72%)'; }

/** Colour string with alpha: accepts #rrggbb or hsl(...). */
export function tint(col: string, a: number): string {
  if (col.startsWith('hsl(')) return 'hsla(' + col.slice(4, -1) + ',' + a.toFixed(3) + ')';
  const [r, g, b] = hex(col);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
}

export function glow(g: Ctx, x: number, y: number, r: number, col: string, a: number): void {
  if (r <= 0.5 || a <= 0.01) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, tint(col, Math.min(1, a))); gr.addColorStop(1, tint(col, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

export function rays(g: Ctx, x: number, y: number, n: number, len: number, rot: number, cols: string[], a: number): void {
  if (a <= 0.01 || len <= 1) return;
  g.save(); g.globalAlpha *= a;
  const grads = cols.map(c => { const gr = g.createRadialGradient(x, y, 0, x, y, len); gr.addColorStop(0, tint(c, 0.95)); gr.addColorStop(1, tint(c, 0)); return gr; });
  const w = (Math.PI / n) * 0.42;
  for (let i = 0; i < n; i++) {
    const an = rot + (i / n) * TAU;
    g.fillStyle = grads[i % grads.length];
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an - w) * len, y + Math.sin(an - w) * len); g.lineTo(x + Math.cos(an + w) * len, y + Math.sin(an + w) * len); g.closePath(); g.fill();
  }
  g.restore();
}

/** Four-point twinkle. */
export function sparkle(g: Ctx, x: number, y: number, s: number, col: string): void {
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.28, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.28, y); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y + s * 0.28); g.lineTo(x + s, y); g.lineTo(x, y - s * 0.28); g.closePath(); g.fill();
}

function oval(g: Ctx, x: number, y: number, rx: number, ry: number): void { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
function ring(g: Ctx, x: number, y: number, rx: number, ry: number, a0 = 0, a1 = TAU): void { g.beginPath(); g.ellipse(x, y, rx, ry, 0, a0, a1); g.stroke(); }

/** Base plate under a cell. Common is a flat disc; each tier adds a darker core, a rune ring, a pulse and finally a rainbow rim. */
export function plate(g: Ctx, z: number, x: number, y: number, t: number, col: string): void {
  const L = TIER_LOOK[z], rx = L.plate, ry = rx * 0.36;
  g.save();
  if (z >= 3) glow(g, x, y - 2, rx + 9, z >= 4 ? hue(t * 80) : col, 0.45 + 0.12 * Math.sin(t * 4));
  g.globalAlpha = 0.32; g.fillStyle = '#22151d'; oval(g, x, y + 1.3, rx + 1, ry + 0.6);
  if (z <= 1) {
    g.globalAlpha = 0.92; g.fillStyle = col; oval(g, x, y, rx, ry);
    g.globalAlpha = 0.45; g.fillStyle = '#ffffff'; oval(g, x, y - 0.7, rx * 0.68, ry * 0.45);
    if (z === 1) { g.globalAlpha = 0.85; g.strokeStyle = '#d6ecff'; g.lineWidth = 0.7; ring(g, x, y, rx, ry); }
    g.restore();
    return;
  }
  g.globalAlpha = 0.9; g.fillStyle = z === 2 ? '#3a2363' : z === 3 ? '#4d3208' : '#3d0f2c'; oval(g, x, y, rx, ry);
  g.globalAlpha = 1;
  g.save(); g.translate(x, y); g.scale(1, 0.36); glow(g, 0, 0, rx, z >= 4 ? hue(t * 80 + 40) : col, 0.6); g.restore();
  g.strokeStyle = z === 2 ? '#e6d6ff' : z === 3 ? '#fff0b8' : '#ffffff'; g.lineWidth = 0.6;
  g.setLineDash([1.5, 1.5]); g.lineDashOffset = -t * 6 * (z === 3 ? -1 : 1); ring(g, x, y, rx * 0.68, ry * 0.68); g.setLineDash([]);
  if (z >= 4) { for (let s = 0; s < 12; s++) { g.strokeStyle = hue(t * 140 + s * 30); g.lineWidth = 1.3; ring(g, x, y, rx, ry, (s / 12) * TAU, ((s + 1) / 12) * TAU + 0.02); } }
  else { g.strokeStyle = col; g.lineWidth = 1.1; ring(g, x, y, rx, ry); }
  if (z >= 3) {
    const ph = (t * (z >= 4 ? 0.9 : 0.6)) % 1;
    g.globalAlpha = 1 - ph; g.strokeStyle = z >= 4 ? hue(t * 80) : col; g.lineWidth = 1; ring(g, x, y, rx + ph * 6, ry + ph * 2.2);
    g.globalAlpha = 1; g.fillStyle = z >= 4 ? '#ffffff' : '#fff3c4';
    for (let k = 0; k < 6; k++) { const a = t * 1.2 + (k / 6) * TAU; g.fillRect(x + Math.cos(a) * rx - 0.7, y + Math.sin(a) * ry - 0.7, 1.4, 1.4); }
  }
  g.restore();
}

/** Flickering rainbow flames that rise around a mythic unit. */
function flames(g: Ctx, x: number, y: number, t: number): void {
  for (let i = 0; i < 10; i++) {
    const ph = (t * 1.3 + i / 10) % 1, fx = x + Math.sin(i * 2.4 + t * 2) * 9 * (1 - ph * 0.5), fy = y + 9 - ph * 22, r = 4.5 * (1 - ph) + 1;
    glow(g, fx, fy, r * 1.8, hue(t * 80 + i * 25), 0.5 * (1 - ph));
  }
}

/** Everything drawn behind the sprite: rays, flames and the aura glow. y is the centre of the body. */
export function auraBack(g: Ctx, z: number, x: number, y: number, t: number, col: string): void {
  const L = TIER_LOOK[z];
  if (!L.aura) return;
  g.save();
  if (L.rays) rays(g, x, y, L.rays, L.aura + 10 + Math.sin(t * 2) * 2, t * (z >= 4 ? 0.9 : 0.5), z >= 4 ? [hue(t * 80), '#fff3c4'] : [col, '#fff3c4'], z >= 4 ? 0.55 : 0.42);
  if (L.flames) flames(g, x, y, t);
  glow(g, x, y, L.aura + Math.sin(t * 3) * 1.5, z >= 4 ? hue(t * 80 + 60) : col, z >= 3 ? 0.5 : 0.42);
  g.restore();
}

/** Orbs circle mythic units; front=false draws the half behind the sprite. */
export function orbs(g: Ctx, z: number, x: number, y: number, t: number, front: boolean): void {
  const n = TIER_LOOK[z].orbs;
  for (let k = 0; k < n; k++) {
    const a = t * 2.2 + (k / n) * TAU, s = Math.sin(a);
    if ((s > 0) !== front) continue;
    const ox = x + Math.cos(a) * 13, oy = y + 3 + s * 4.5;
    glow(g, ox, oy, 4.5, hue(t * 80 + k * 120), 0.75);
    g.fillStyle = '#ffffff'; g.fillRect(Math.round(ox) - 1, Math.round(oy) - 1, 2, 2);
  }
}

/** Halo above legendary and mythic heads; mythic adds a twinkling star. */
export function halo(g: Ctx, z: number, x: number, y: number, t: number): void {
  const by = y + Math.sin(t * 2.5) * 0.8;
  g.save();
  glow(g, x, by, 8, '#ffd86b', 0.35);
  g.lineWidth = 1.3; g.strokeStyle = z >= 4 ? '#fff3c4' : '#ffd86b'; ring(g, x, by, 5.5, 1.7);
  g.lineWidth = 0.6; g.strokeStyle = '#ffffff'; ring(g, x, by, 5.5, 1.7, Math.PI * 1.05, Math.PI * 1.6);
  if (z >= 4) { const s = 2.6 + Math.sin(t * 6) * 0.9; sparkle(g, x, by - 5 + Math.sin(t * 3), s + 1, hue(t * 80)); sparkle(g, x, by - 5 + Math.sin(t * 3), s, '#ffffff'); }
  g.restore();
}
