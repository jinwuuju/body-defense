// Code-drawn pixel sprites (same approach as the reporter RPG: no image files, shared outline rule).
import { ellipse, hash2, hex, makeCanvas, mix, px, rect, shade, type Ctx } from '../art/pixel';
import { ZONES, type ZoneDef } from '../data/defs';
import { COLS, H, PH, PW, PX0, PX1, PY0, PY1, ROWS, W, cellCenter } from '../core/sim';

const INK = '#22151d', EYE = '#33243f';

/** Coloured outline: each edge pixel takes a dark version of the colour it wraps. */
function softOutline(c: HTMLCanvasElement): void {
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const w = c.width, h = c.height, img = g.getImageData(0, 0, w, h), d = img.data;
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 96;
  const marks: [number, string][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (solid(x, y)) continue;
    const n = [[x, y + 1], [x, y - 1], [x - 1, y], [x + 1, y]].find(p => solid(p[0], p[1]));
    if (!n) continue;
    const i = (n[1] * w + n[0]) * 4;
    const col = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
    marks.push([y * w + x, mix(col, INK, 0.74)]);
  }
  for (const [i, col] of marks) { const [r, gg, b] = hex(col); d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
}

function bean(g: Ctx, cx: number, cy: number, rx: number, ry: number, col: string): void {
  ellipse(g, cx, cy, rx, ry, shade(col, -0.2));
  ellipse(g, cx, cy - 1, rx, ry - 1, col);
  rect(g, cx - Math.round(rx * 0.5), cy - ry + 2, 2, 1, shade(col, 0.5));
}
function eyes(g: Ctx, x: number, y: number, gap = 5): void {
  rect(g, x, y, 2, 3, EYE); rect(g, x + gap, y, 2, 3, EYE);
  px(g, x, y, '#ffffff'); px(g, x + gap, y, '#ffffff');
}
function face(g: Ctx, y: number, cheek = '#f39a92'): void {
  eyes(g, 6, y);
  px(g, 5, y + 3, cheek); px(g, 13, y + 3, cheek); px(g, 9, y + 3, '#c4566a');
}
function feet(g: Ctx, col: string): void { rect(g, 6, 17, 2, 1, col); rect(g, 10, 17, 2, 1, col); }
function paintY(g: Ctx, f: number, col: string, tip: string): void {
  rect(g, 8, 9, 3, 8, col);
  for (let i = 0; i < 5; i++) { rect(g, 6 - i, 8 - i, 3, 2, col); rect(g, 10 + i, 8 - i, 3, 2, col); }
  ellipse(g, 3, 3 - f, 1, 1, tip); ellipse(g, 15, 3 - f, 1, 1, tip);
  ellipse(g, 9, 10, 3, 3, col);
  rect(g, 7, 9, 1, 2, EYE); rect(g, 11, 9, 1, 2, EYE); px(g, 9, 12, '#c4566a');
}

type UnitPaint = (g: Ctx, f: number) => void;
const UNIT_PAINT: Record<string, UnitPaint> = {
  hair: (g, f) => {
    bean(g, 9, 11, 6, 5, '#b98556');
    for (let i = 0; i < 5; i++) { const s = (i + f) % 2; rect(g, 5 + i * 2, 2 + s, 1, 5 - s, '#5d3b22'); }
    face(g, 10); feet(g, '#7a5232');
  },
  mucus: (g, f) => {
    ellipse(g, 9, 12, 6, 4, '#9ec44f'); ellipse(g, 9, 11, 6, 4, '#bfe06a'); ellipse(g, 9, 7, 4, 3, '#bfe06a');
    rect(g, 6, 5, 2, 1, '#eef9c0'); rect(g, 15, 12 + f, 1, 2, '#bfe06a');
    face(g, 9, '#e59a6a');
  },
  cilia: (g, f) => {
    bean(g, 9, 11, 6, 5, '#f29bb0');
    for (let i = 0; i < 5; i++) { const x = 5 + i * 2, lean = (i + f) % 2 ? 1 : -1; rect(g, x, 3, 1, 4, '#ffd3de'); px(g, x + lean, 2, '#ffd3de'); }
    face(g, 10, '#e0607f'); feet(g, '#c96f86');
  },
  cough: (g, f) => {
    bean(g, 8, 10, 6, 6, '#a9d8f0'); eyes(g, 5, 7);
    rect(g, 7, 11, 3, 2 + f, EYE);
    rect(g, 15, 8 - f, 3, 1, '#ffffff'); rect(g, 15, 11, 2 + f, 1, '#ffffff'); rect(g, 15, 14 + f, 3, 1, '#e3f4ff');
    feet(g, '#6fa9c9');
  },
  macro: (g, f) => {
    ellipse(g, 9, 11, 8, 6, '#8a66c4'); ellipse(g, 9, 10, 8, 6, '#b08be0');
    ellipse(g, 2, 8 + f, 2, 2, '#b08be0'); ellipse(g, 15, 14 - f, 2, 2, '#b08be0');
    eyes(g, 6, 7); rect(g, 6, 12, 7, 2 + f, '#4a2460'); px(g, 7, 12, '#ffffff'); px(g, 11, 12, '#ffffff');
  },
  mask: (g, f) => {
    bean(g, 9, 10, 6, 6, '#fbe3c0'); eyes(g, 6, 7);
    rect(g, 4, 10, 11, 5, '#f7fbff'); rect(g, 4, 12, 11, 1, '#c9d6e2'); px(g, 3, 10, '#c9d6e2'); px(g, 15, 10, '#c9d6e2');
    ellipse(g, 15, 3 - f, 2, 2, '#bfe9ff'); px(g, 14, 2 - f, '#ffffff');
    feet(g, '#c9a877');
  },
  neutro: (g, f) => {
    bean(g, 9, 10, 6, 6, '#efe6f7'); eyes(g, 6, 7);
    ellipse(g, 7, 12, 1, 1, '#8a5fc0'); ellipse(g, 9, 13 + f, 1, 1, '#8a5fc0'); ellipse(g, 11, 12, 1, 1, '#8a5fc0');
    feet(g, '#b9a9cc');
  },
  anti: (g, f) => paintY(g, f, '#f2c14e', '#fff0b8'),
  vax: (g, f) => {
    rect(g, 9, f, 1, 4, '#c9d2da'); rect(g, 6, 4, 7, 10, '#eaf6ff'); rect(g, 7, 7 + f, 5, 6 - f, '#6cc5f0');
    rect(g, 8, 14, 3, 2, '#8fa3b5'); rect(g, 6, 16, 7, 1, '#8fa3b5');
    rect(g, 7, 9, 1, 2, EYE); rect(g, 11, 9, 1, 2, EYE);
    px(g, 15, 2, '#ffd24a'); px(g, 14, 3, '#ffd24a'); px(g, 16, 3, '#ffd24a'); px(g, 15, 4, '#ffd24a'); px(g, 15, 3, '#fff3b0');
  },
  abx: (g, f) => {
    ellipse(g, 6, 10 - f, 4, 4, '#ef6a6a'); ellipse(g, 12, 10 - f, 4, 4, '#fff6ee');
    rect(g, 6, 6 - f, 3, 9, '#ef6a6a'); rect(g, 9, 6 - f, 4, 9, '#fff6ee'); rect(g, 4, 7 - f, 3, 1, '#ffb0a8');
    eyes(g, 6, 9 - f); feet(g, '#b9b0a8');
  },
  avx: (g, f) => {
    const c = '#6c8df0';
    rect(g, 5, 4 - f, 9, 13, c); rect(g, 4, 5 - f, 11, 11, c); rect(g, 4, 11 - f, 11, 1, shade(c, -0.25)); rect(g, 6, 5 - f, 3, 1, shade(c, 0.5));
    eyes(g, 6, 7 - f); feet(g, '#4a63b0');
  },
  ics: (g, f) => {
    rect(g, 7, 1, 4, 3, '#c9d2da'); rect(g, 6, 3, 6, 10, '#7fd0c8'); rect(g, 6, 11, 10, 5, '#5fb3ab');
    rect(g, 7, 6, 1, 2, EYE); rect(g, 10, 6, 1, 2, EYE);
    px(g, 17, 12 - f, '#ffffff'); px(g, 17, 14 + f, '#ffffff'); px(g, 16, 13, '#dff6f2');
  },
  esc: (g, f) => {
    ellipse(g, 9, 12, 8, 4, '#d9869c'); ellipse(g, 9, 11, 8, 4, '#f6a8bd');
    for (let x = 2; x <= 16; x += 2) { const up = (x / 2 + f) % 2; rect(g, x, 4 + up, 1, 4 - up, '#ffd9e3'); }
    ellipse(g, 9, 3, 2, 1, '#c6e37a');
    face(g, 10, '#e0607f');
  },
  memory: (g, f) => {
    paintY(g, f, '#ffe27a', '#ffffff');
    px(g, 9, 4, '#7fdcca'); px(g, 8, 5, '#7fdcca'); px(g, 9, 5, '#ffffff'); px(g, 10, 5, '#7fdcca'); px(g, 9, 6, '#7fdcca');
  },
  guard: (g, f) => {
    const c = '#6fa6ee';
    rect(g, 3, 3 - f, 13, 8, c); rect(g, 4, 11 - f, 11, 2, c); rect(g, 5, 13 - f, 9, 1, c); rect(g, 6, 14 - f, 7, 1, c); rect(g, 7, 15 - f, 5, 1, c); rect(g, 8, 16 - f, 3, 1, c);
    rect(g, 8, 4 - f, 3, 9, '#ffffff'); rect(g, 5, 7 - f, 9, 3, '#ffffff'); rect(g, 4, 4 - f, 2, 1, shade(c, 0.5));
    rect(g, 7, 8 - f, 1, 2, EYE); rect(g, 11, 8 - f, 1, 2, EYE);
  },
};

function evil(g: Ctx, c: number, y: number, d: number, s = 2): void {
  rect(g, c - d - s + 1, y, s, s + 1, EYE); rect(g, c + d, y, s, s + 1, EYE);
  px(g, c - d - s + 1, y, '#ffffff'); px(g, c + d + s - 1, y, '#ffffff');
  px(g, c - d + 1, y - 1, EYE); px(g, c + d - 1, y - 1, EYE);
}
function virus(g: Ctx, c: number, r: number, body: string, knob: string, f: number): void {
  const k = r > 8 ? 3 : 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (f ? 0.22 : 0);
    rect(g, c + Math.round(Math.cos(a) * (r + 2)) - 1, c + Math.round(Math.sin(a) * (r + 2)) - 1, k, k, knob);
  }
  bean(g, c, c, r, r, body);
}
function crown(g: Ctx, c: number, y: number): void {
  rect(g, c - 4, y + 1, 9, 2, '#ffd24a'); px(g, c - 4, y, '#ffd24a'); px(g, c, y, '#ffd24a'); px(g, c + 4, y, '#ffd24a'); px(g, c, y + 1, '#ff7a8a');
}

type EnemyPaint = (g: Ctx, c: number, r: number, f: number) => void;
const ENEMY_PAINT: Record<string, EnemyPaint> = {
  dust: (g, c, r, f) => {
    bean(g, c, c + 1, r, r - 1, '#a8998a'); ellipse(g, c - r + 1, c - 1, 2, 2, '#a8998a'); ellipse(g, c + r - 2, c + 2 + f, 2, 2, '#b8aa9b');
    px(g, c + 2, c + 3, '#8a7c6e'); px(g, c - 3, c + 3, '#8a7c6e'); evil(g, c, c - 1, 2);
  },
  pm: (g, c, _r, f) => {
    ellipse(g, c - 2, c + 1, 2, 2, '#6d6875'); ellipse(g, c + 2, c + f, 2, 2, '#5b5663'); ellipse(g, c, c - 2, 2, 2, '#7b7684');
    px(g, c - 1, c, '#ffffff'); px(g, c + 1, c, '#ffffff');
  },
  pollen: (g, c, r, f) => {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + f * 0.26; px(g, c + Math.round(Math.cos(a) * (r + 1)), c + Math.round(Math.sin(a) * (r + 1)), '#c99a1e'); }
    bean(g, c, c, r, r, '#f2cf4a'); px(g, c - 2, c + 3, '#d9a92a'); px(g, c + 3, c - 3, '#d9a92a'); evil(g, c, c - 1, 2);
  },
  smoke: (g, c, _r, f) => {
    ellipse(g, c - 3, c + 2, 4, 3, '#8d8d99'); ellipse(g, c + 3, c + 1 + f, 4, 3, '#9a9aa6'); ellipse(g, c, c - 2 - f, 4, 3, '#b3b3be');
    rect(g, c - 3, c, 2, 1, EYE); rect(g, c + 2, c, 2, 1, EYE); px(g, c, c + 2, EYE);
  },
  cold: (g, c, r, f) => { virus(g, c, r, '#7fcf7a', '#4f9e58', f); evil(g, c, c - 1, 2); px(g, c, c + 3, '#e0607f'); },
  flu: (g, c, r, f) => { virus(g, c, r, '#e0607f', '#8a3a9a', f); evil(g, c, c - 1, 2); rect(g, c - 1, c + 3, 3, 1, EYE); },
  bact: (g, c, _r, f) => {
    bean(g, c - 3, c, 4, 5, '#58b8c8'); bean(g, c + 3, c + f, 4, 5, '#6cc8d6');
    rect(g, c - 4, c - 1, 2, 3, EYE); rect(g, c + 3, c - 1 + f, 2, 3, EYE); px(g, c - 4, c - 1, '#ffffff'); px(g, c + 3, c - 1 + f, '#ffffff');
  },
  resist: (g, c, _r, f) => {
    bean(g, c - 3, c, 4, 5, '#8a66d0'); bean(g, c + 3, c + f, 4, 5, '#9a7ae0');
    rect(g, c - 4, c - 2, 2, 3, EYE); rect(g, c + 3, c - 2 + f, 2, 3, EYE); px(g, c - 4, c - 2, '#ffffff'); px(g, c + 3, c - 2 + f, '#ffffff');
    rect(g, c - 2, c + 2, 5, 4, '#e6e9f2'); rect(g, c, c + 3, 1, 2, '#8a66d0'); rect(g, c - 1, c + 4, 3, 1, '#8a66d0');
  },
  wrong: (g, c, _r, f) => {
    rect(g, c - 5, c - 6 + f, 11, 12, '#f7f0de'); px(g, c - 4, c + 6 + f, '#f7f0de'); px(g, c, c + 6 + f, '#f7f0de'); px(g, c + 4, c + 6 + f, '#f7f0de');
    for (let i = 0; i < 6; i++) { rect(g, c - 3 + i, c - 4 + i + f, 2, 1, '#e0475a'); rect(g, c + 2 - i, c - 4 + i + f, 2, 1, '#e0475a'); }
  },
  pmstorm: (g, c, _r, f) => {
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + f * 0.3, d = (i % 3) * 3 + 1; ellipse(g, c + Math.round(Math.cos(a) * d), c + Math.round(Math.sin(a) * d), 3, 3, i % 2 ? '#5b5663' : '#7b7684'); }
    evil(g, c, c - 1, 3, 3);
  },
  bossFlu: (g, c, r, f) => {
    virus(g, c, r, '#e0607f', '#8a3a9a', f); evil(g, c, c - 3, 4, 3);
    rect(g, c - 4, c + 4, 9, 2, EYE); px(g, c - 2, c + 4, '#ffffff'); px(g, c + 2, c + 4, '#ffffff'); crown(g, c, 1);
  },
  bossAsthma: (g, c, r, f) => {
    ellipse(g, c, c, r, r, '#c9474a'); ellipse(g, c, c - 1, r, r - 1, '#e8615a');
    ellipse(g, c - 7, c + 5, 2, 3, '#f08a80'); ellipse(g, c + 7, c + 5, 2, 3, '#f08a80');
    ellipse(g, c, c + 4, 4 - f, 5 - f, '#5a1626'); rect(g, c - 1, c + 1, 1, 4, '#bfe06a');
    evil(g, c, c - 7, 4, 3);
  },
  bossPneu: (g, c, _r, f) => {
    bean(g, c - 6, c, 7, 9, '#4aa6b8'); bean(g, c + 6, c + f, 7, 9, '#5cb8c8');
    rect(g, c - 8, c - 3, 3, 4, EYE); rect(g, c + 5, c - 3 + f, 3, 4, EYE); px(g, c - 8, c - 3, '#ffffff'); px(g, c + 7, c - 3 + f, '#ffffff');
    px(g, c - 5, c - 4, EYE); px(g, c + 4, c - 4 + f, EYE);
    rect(g, c - 3, c + 4, 7, 2, EYE);
    ellipse(g, c - 10, c + 10, 1, 2, '#8fd0ff'); ellipse(g, c + 10, c + 9, 1, 2, '#8fd0ff');
    crown(g, c, 1);
  },
};

const cache = new Map<string, HTMLCanvasElement>();
export const US = 20;

export function unitSprite(id: string, f: number): HTMLCanvasElement {
  const key = 'u' + id + f;
  let c = cache.get(key);
  if (!c) {
    const m = makeCanvas(US, US);
    m.g.translate(1, 1);
    (UNIT_PAINT[id] || UNIT_PAINT.hair)(m.g, f);
    m.g.setTransform(1, 0, 0, 1, 0, 0);
    softOutline(m.c);
    c = m.c; cache.set(key, c);
  }
  return c;
}
export function enemySprite(id: string, r: number, f: number, white = false): HTMLCanvasElement {
  const key = 'e' + id + f + (white ? 'w' : '');
  let c = cache.get(key);
  if (!c) {
    if (white) {
      const src = enemySprite(id, r, f), m = makeCanvas(src.width, src.height);
      m.g.drawImage(src, 0, 0); m.g.globalCompositeOperation = 'source-in'; m.g.fillStyle = '#ffffff'; m.g.fillRect(0, 0, src.width, src.height);
      c = m.c;
    } else {
      const size = r * 2 + 10, m = makeCanvas(size, size);
      (ENEMY_PAINT[id] || ENEMY_PAINT.dust)(m.g, r + 5, r, f);
      softOutline(m.c);
      c = m.c;
    }
    cache.set(key, c);
  }
  return c;
}
const urls = new Map<string, string>();
export function unitIcon(id: string): string { let u = urls.get('u' + id); if (!u) { u = unitSprite(id, 0).toDataURL(); urls.set('u' + id, u); } return u; }
export function enemyIcon(id: string, r: number): string { let u = urls.get('e' + id); if (!u) { u = enemySprite(id, r, 0).toDataURL(); urls.set('e' + id, u); } return u; }

function decor(g: Ctx, z: number, P: ZoneDef): void {
  const hi = shade(P.wall, 0.16), lo = shade(P.wall, -0.14);
  if (z === 0) {
    for (let k = 0; k < 3; k++) { const x = 44 + k * 6, y = 5 + k * 10, w = 126 - k * 12; rect(g, x, y, w, 6, hi); rect(g, x, y + 5, w, 1, lo); rect(g, x + 2, y + 1, w - 4, 1, shade(P.wall, 0.3)); }
  } else if (z === 1) {
    ellipse(g, 62, 20, 12, 7, lo); ellipse(g, 62, 19, 12, 7, hi); rect(g, 60, 26, 4, 8, hi);
    for (let i = 0; i < 12; i++) { rect(g, 112 + i, 8 + i * 2, 2, 2, '#fff6f0'); rect(g, 158 - i, 8 + i * 2, 2, 2, '#fff6f0'); }
  } else if (z === 2) {
    for (let x = 36; x < W - 8; x += 16) { rect(g, x, 3, 9, 30, '#f6ece2'); rect(g, x, 3, 9, 1, '#ffffff'); rect(g, x, 32, 9, 1, '#d9c6b4'); rect(g, x, H - 11, 9, 8, '#f6ece2'); }
  } else {
    for (let i = 0; i < 12; i++) { const x = 40 + Math.floor(hash2(i, 1, 7) * 130), y = 7 + Math.floor(hash2(i, 2, 7) * 22), r = 4 + Math.floor(hash2(i, 3, 7) * 3); ellipse(g, x, y, r, r, lo); ellipse(g, x, y, r - 1, r - 1, shade(P.wall, 0.24)); px(g, x - 1, y - 2, '#ffffff'); }
    rect(g, 34, 34, 140, 1, '#d0505a'); rect(g, 34, 36, 140, 1, '#6c8df0');
  }
}

export function background(z: number): HTMLCanvasElement {
  const P = ZONES[z], { c, g } = makeCanvas(W, H), t = 9;
  rect(g, 0, 0, W, H, P.wall);
  for (let y = 0; y < H; y += 2) for (let x = (y % 4) / 2; x < W; x += 2) {
    const h = hash2(x, y, z + 3);
    if (h < 0.07) px(g, x, y, shade(P.wall, -0.1)); else if (h > 0.95) px(g, x, y, shade(P.wall, 0.12));
  }
  decor(g, z, P);
  rect(g, PX0 - t, 0, 2 * t, PY0, P.edge);
  rect(g, PX0 - t, PY0 - t, PW + 2 * t, PH + 2 * t, P.edge);
  rect(g, PX0 - t + 1, PY0 - t + 1, PW + 2 * t - 2, PH + 2 * t - 2, P.lumen);
  rect(g, PX0 - t + 1, 0, 2 * t - 2, PY0, P.lumen);
  rect(g, PX0 + t, PY0 + t, PW - 2 * t, PH - 2 * t, P.edge);
  rect(g, PX0 + t + 1, PY0 + t + 1, PW - 2 * t - 2, PH - 2 * t - 2, P.floor);
  const ar = shade(P.lumen, -0.14);
  for (let x = PX0 + 16; x < PX1 - 8; x += 22) {
    px(g, x, PY0 - 1, ar); px(g, x + 1, PY0, ar); px(g, x, PY0 + 1, ar);
    px(g, x + 1, PY1 - 1, ar); px(g, x, PY1, ar); px(g, x + 1, PY1 + 1, ar);
  }
  for (let y = PY0 + 16; y < PY1 - 8; y += 22) {
    px(g, PX1 - 1, y, ar); px(g, PX1, y + 1, ar); px(g, PX1 + 1, y, ar);
    px(g, PX0 - 1, y + 1, ar); px(g, PX0, y, ar); px(g, PX0 + 1, y + 1, ar);
  }
  for (let y = 6; y < PY0 - 12; y += 10) { px(g, PX0 - 1, y, ar); px(g, PX0, y + 1, ar); px(g, PX0 + 1, y, ar); }
  if (z === 0) for (const y of [3, 9, 15]) { rect(g, PX0 - t + 1, y, 4, 1, '#5d3b22'); rect(g, PX0 + t - 5, y + 3, 4, 1, '#5d3b22'); }
  for (let i = 0; i < COLS * ROWS; i++) {
    const p = cellCenter(i);
    rect(g, p.x - 11, p.y - 11, 22, 22, shade(P.tile, -0.14)); rect(g, p.x - 11, p.y - 11, 22, 21, P.tile); rect(g, p.x - 10, p.y - 11, 20, 1, shade(P.tile, 0.35));
    px(g, p.x - 11, p.y - 11, P.floor); px(g, p.x + 10, p.y - 11, P.floor); px(g, p.x - 11, p.y + 10, P.floor); px(g, p.x + 10, p.y + 10, P.floor);
  }
  return c;
}
