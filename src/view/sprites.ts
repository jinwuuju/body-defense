// Code-drawn pixel sprites (same approach as the reporter RPG: no image files, shared outline rule).
import { ellipse, hash2, hex, makeCanvas, mix, outline, px, rect, shade, type Ctx } from '../art/pixel';
import { UNIT, stageOf, type ZoneDef } from '../data/defs';
import { TIER_LOOK } from './tiers';
import { COLS, PH, PW, PX0, PY0, ROWS, cellCenter } from '../core/sim';
import { MAP_H, MAP_W, type Layout } from './layout';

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
  ellipse(g, cx, cy, rx, ry, shade(col, -0.28));
  ellipse(g, cx, cy - 1, rx, ry - 1, shade(col, -0.1));
  ellipse(g, cx - 1, cy - 2, rx - 1, ry - 2, col);
  rect(g, cx - Math.round(rx * 0.5), cy - ry + 2, 2, 1, shade(col, 0.55));
  px(g, cx - Math.round(rx * 0.5) - 1, cy - ry + 3, shade(col, 0.4));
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
  // the shrunken health reporter: home-screen hero
  reporter: (g, f) => {
    rect(g, 7, 15, 2, 3 - f, '#34405e'); rect(g, 10, 15, 2, 2 + f, '#34405e');
    rect(g, 5, 10, 9, 6, '#5b8fd6'); rect(g, 5, 10, 9, 1, '#8fb8f0'); rect(g, 9, 11, 1, 5, '#3f6fb8');
    rect(g, 6, 12, 2, 2, '#ffffff'); px(g, 6, 12, '#e0475a');
    rect(g, 13, 10 - f, 5, 6, '#fff6ee'); rect(g, 13, 10 - f, 5, 1, '#e0475a'); rect(g, 14, 12 - f, 3, 1, '#b8aeb8'); rect(g, 14, 14 - f, 2, 1, '#b8aeb8');
    ellipse(g, 9, 6, 4, 4, '#ffd7b8');
    rect(g, 5, 2, 9, 3, '#5a3a22'); px(g, 5, 5, '#5a3a22'); px(g, 13, 5, '#5a3a22'); px(g, 8, 2, '#7a5232');
    eyes(g, 7, 5, 3); px(g, 6, 8, '#f39a92'); px(g, 12, 8, '#f39a92'); px(g, 9, 8, '#c4566a');
  },
  guard: (g, f) => {
    const c = '#6fa6ee';
    rect(g, 3, 3 - f, 13, 8, c); rect(g, 4, 11 - f, 11, 2, c); rect(g, 5, 13 - f, 9, 1, c); rect(g, 6, 14 - f, 7, 1, c); rect(g, 7, 15 - f, 5, 1, c); rect(g, 8, 16 - f, 3, 1, c);
    rect(g, 8, 4 - f, 3, 9, '#ffffff'); rect(g, 5, 7 - f, 9, 3, '#ffffff'); rect(g, 4, 4 - f, 2, 1, shade(c, 0.5));
    rect(g, 7, 8 - f, 1, 2, EYE); rect(g, 11, 8 - f, 1, 2, EYE);
  },

  // Stage 2: esophagus and stomach. Common: simple beans and drops; legend and mythic: tools, emblems, more parts.
  saliva: (g, f) => {
    const c = '#a9dcf5';
    ellipse(g, 9, 12, 6, 5, shade(c, -0.25)); ellipse(g, 9, 11, 6, 5, c);
    px(g, 9, 2 + f, c); rect(g, 8, 3 + f, 3, 2, c); rect(g, 7, 5 + f, 5, 2, c);
    rect(g, 5, 8, 2, 1, '#eaf8ff'); px(g, 5, 9, '#eaf8ff');
    face(g, 10, '#f39a92'); feet(g, '#6fa9c9');
    px(g, 16, 5 - f, '#ffffff'); ellipse(g, 16, 9 + f, 1, 1, '#dff3ff');
  },
  peri: (g, f) => {
    const c = '#e98b84', d = shade(c, -0.3);
    bean(g, 9, 11, 6, 5, c);
    rect(g, 4, 13 + f, 11, 1, d); rect(g, 5, 15 - f, 9, 1, d);
    rect(g, 1, 10 - f, 2, 3, c); px(g, 1, 9 - f, shade(c, 0.4)); rect(g, 16, 10 + f, 2, 3, c); px(g, 17, 9 + f, shade(c, 0.4));
    face(g, 9, '#ffb3a8'); feet(g, '#b85c5c');
  },
  gmucus: (g, f) => {
    const c = '#eef1f8';
    ellipse(g, 9, 12, 7, 4, '#bcc8dc'); ellipse(g, 9, 11, 7, 4, c); ellipse(g, 9, 8, 5, 3, c);
    rect(g, 6, 6, 2, 1, '#ffffff'); rect(g, 3, 13, 13, 1, '#d6deec');
    rect(g, 1, 11 + f, 1, 2, c); px(g, 17, 12 - f, '#d6deec');
    face(g, 9, '#f3a0a0');
  },
  gacid: (g, f) => {
    rect(g, 7, 1, 5, 1, '#b8c9bd'); rect(g, 7, 2, 5, 3, '#e6f2ea'); rect(g, 8, 2, 1, 3, '#ffffff');
    ellipse(g, 9, 10, 7, 6, '#d6efdc');
    ellipse(g, 9, 12, 6, 3, '#8fd14f'); rect(g, 3, 10, 13, 1, '#b5e36e');
    px(g, 6, 12 - f, '#d8f5a8'); px(g, 12, 11 + f, '#d8f5a8'); px(g, 9, 13 - f, '#e8ffc0');
    eyes(g, 6, 6); px(g, 9, 9, '#4f7a22'); px(g, 4, 8, '#f39a92'); px(g, 14, 8, '#f39a92');
    feet(g, '#6f9a52');
  },
  iga: (g, f) => {
    const c = '#62c9b8', tip = '#d9fff6';
    for (const [x, d] of [[5, 0], [13, f]]) {
      rect(g, x - 1, 6 - d, 2, 8 + d, c);
      rect(g, x - 3, 5 - d, 2, 3, c); rect(g, x + 1, 5 - d, 2, 3, c);
      px(g, x - 3, 4 - d, tip); px(g, x + 2, 4 - d, tip);
    }
    rect(g, 4, 14, 11, 2, shade(c, -0.2)); ellipse(g, 9, 12, 3, 3, c);
    rect(g, 7, 11, 1, 2, EYE); rect(g, 11, 11, 1, 2, EYE); px(g, 9, 14, '#c4566a');
    feet(g, '#3f9c8c');
  },
  habit: (g, f) => {
    const c = '#9fb7f0';
    bean(g, 8, 11, 5, 6, c); rect(g, 3, 13, 10, 1, shade(c, -0.25));
    eyes(g, 5, 9); px(g, 4, 12, '#f39a92'); px(g, 12, 12, '#f39a92'); px(g, 8, 12, '#c4566a');
    ellipse(g, 15, 6, 3, 3, '#fff6ee'); px(g, 15, 3, '#e0475a'); rect(g, 15, 5 - f, 1, 2, EYE); rect(g, 15, 6, 2 - f, 1, EYE);
    feet(g, '#6f83c0');
  },
  les: (g, f) => {
    const c = '#d8707c';
    ellipse(g, 9, 11, 8, 6, shade(c, -0.3)); ellipse(g, 9, 10, 8, 6, c);
    for (let i = 0; i < 5; i++) rect(g, 3 + i * 3, 13, 1, 2, shade(c, -0.18));
    ellipse(g, 9, 11, 3, 1 + f, '#5a1e2c'); rect(g, 7, 11, 5, 1, '#8a3444');
    rect(g, 0, 8 - f, 2, 4, c); rect(g, 0, 6 - f, 3, 2, shade(c, 0.25));
    rect(g, 17, 8 - f, 2, 4, c); rect(g, 16, 6 - f, 3, 2, shade(c, 0.25));
    eyes(g, 6, 6); px(g, 5, 9, '#ffb3bd'); px(g, 13, 9, '#ffb3bd');
    rect(g, 6, 4, 2, 1, shade(c, 0.5));
    feet(g, '#9a4650');
  },
  lympho: (g, f) => {
    ellipse(g, 9, 11, 7, 6, '#bfc1f2'); ellipse(g, 9, 10, 7, 6, '#e4e5ff');
    ellipse(g, 9, 10, 5, 5, '#6d63c9'); px(g, 7, 7, '#8f86e6'); px(g, 12, 13, '#5a51ad');
    for (const [x, d] of [[6, 0], [9, f], [12, 0]]) { rect(g, x, 2 + d, 1, 3 - d, '#c9c4ff'); px(g, x - 1, 1 + d, '#c9c4ff'); px(g, x + 1, 1 + d, '#c9c4ff'); }
    rect(g, 6, 8, 2, 3, '#ffffff'); rect(g, 11, 8, 2, 3, '#ffffff'); rect(g, 7, 9, 1, 2, EYE); rect(g, 11, 9, 1, 2, EYE);
    px(g, 9, 12, '#ffb3c6');
    feet(g, '#8f86c9');
  },
  screen: (g, f) => {
    rect(g, 3, 3, 11, 14, '#8a6a4a'); rect(g, 4, 4, 9, 12, '#fff6ee');
    rect(g, 6, 2, 5, 2, '#c9d2da'); rect(g, 7, 1, 3, 1, '#c9d2da');
    rect(g, 7, 6, 1, 2, EYE); rect(g, 10, 6, 1, 2, EYE); px(g, 6, 8, '#f39a92'); px(g, 11, 8, '#f39a92'); px(g, 8, 9, '#c4566a'); px(g, 9, 9, '#c4566a');
    px(g, 5, 11, '#4fbf7a'); rect(g, 7, 11, 4, 1, '#c9bfb4'); px(g, 5, 13, '#4fbf7a'); rect(g, 7, 13, 3, 1, '#c9bfb4');
    ellipse(g, 15, 9 + f, 3, 3, '#5d7a96'); ellipse(g, 15, 9 + f, 2, 2, '#cfeeff'); px(g, 14, 8 + f, '#ffffff'); rect(g, 17, 12 + f, 2, 3, '#8a6a4a');
  },
  erad: (g, f) => {
    ellipse(g, 6, 10 - f, 4, 4, '#4fbf7a'); ellipse(g, 12, 10 - f, 4, 4, '#fff6ee');
    rect(g, 6, 6 - f, 3, 9, '#4fbf7a'); rect(g, 9, 6 - f, 4, 9, '#fff6ee'); rect(g, 4, 7 - f, 3, 1, '#a8ecc0');
    eyes(g, 6, 9 - f); px(g, 9, 13 - f, '#c4566a');
    ellipse(g, 2, 4 + f, 2, 2, '#ffd27a'); rect(g, 1, 4 + f, 3, 1, '#d9a23a');
    ellipse(g, 16, 3 - f, 2, 2, '#8fb0ff'); rect(g, 15, 3 - f, 3, 1, '#5f80d6');
    feet(g, '#b9b0a8');
  },
  ppi: (g, f) => {
    const c = '#7d8cf0';
    rect(g, 4, 3, 11, 9, c); rect(g, 5, 12, 9, 2, c); rect(g, 6, 14, 7, 1, c); rect(g, 8, 15, 3, 1, c);
    rect(g, 4, 3, 11, 1, shade(c, 0.4)); rect(g, 4, 10, 11, 1, shade(c, -0.25));
    rect(g, 7, 6, 1, 2, EYE); rect(g, 11, 6, 1, 2, EYE); px(g, 6, 8, '#ffb3c6'); px(g, 12, 8, '#ffb3c6');
    rect(g, 8, 11, 3, 3, '#ffe27a'); px(g, 8, 10, '#ffe27a'); px(g, 10, 10, '#ffe27a'); px(g, 9, 12, '#7a5a18');
    px(g, 17, 5 + f, '#9bd35a'); px(g, 18, 7 + f, '#9bd35a'); px(g, 17, 9 - f, '#ff8a8a');
  },
  endo: (g, f) => {
    for (let i = 0; i < 6; i++) rect(g, 5 + ((i + f) % 2), 12 + i, 3, 1, '#3e4460');
    ellipse(g, 9, 8, 6, 5, '#4f5677'); ellipse(g, 9, 7, 6, 4, '#7880a8'); rect(g, 6, 4, 3, 1, '#aab2d8');
    rect(g, 6, 6, 2, 3, '#ffffff'); rect(g, 10, 6, 2, 3, '#ffffff'); rect(g, 7, 7, 1, 2, EYE); rect(g, 11, 7, 1, 2, EYE);
    px(g, 9, 10, '#ffb3c6');
    rect(g, 15, 6, 2, 4, '#3e4460'); rect(g, 16, 7, 1, 2, '#bff3ff');
    px(g, 18, 7 + f, '#ffffff'); if (f) { px(g, 18, 5, '#fff3b0'); px(g, 18, 10, '#fff3b0'); }
  },
  antireflux: (g, f) => {
    const c = '#f0a0a8';
    rect(g, 5, 2, 9, 14, shade(c, -0.25)); rect(g, 5, 2, 8, 14, c); ellipse(g, 9, 2, 4, 1, shade(c, 0.3));
    for (let y = 4; y < 15; y += 3) { const o = (Math.floor(y / 3) + f) % 2; rect(g, 6 + o, y, 6, 1, shade(c, 0.35)); }
    rect(g, 3, 12, 13, 3, '#d8707c'); rect(g, 3, 12, 13, 1, '#ffd0d6');
    eyes(g, 6, 6); px(g, 5, 9, '#ff8fa0'); px(g, 13, 9, '#ff8fa0'); px(g, 9, 9, '#c4566a');
    ellipse(g, 17, 5 - f, 2, 2, '#bfe6ff'); px(g, 17, 2 - f, '#bfe6ff'); px(g, 16, 4 - f, '#ffffff');
    ellipse(g, 1, 9 + f, 1, 1, '#bfe6ff');
    feet(g, '#b85c66');
  },
  mucwall: (g, f) => {
    ellipse(g, 9, 9, 8, 8, '#cfd8ea'); ellipse(g, 9, 8, 8, 7, '#eef3fb'); ellipse(g, 9, 8, 6, 5, '#f8fbff');
    rect(g, 2, 11, 15, 1, '#c9d6ea'); rect(g, 3, 13, 13, 1, '#c9d6ea');
    rect(g, 9, 5, 1, 3, '#62c9b8'); px(g, 8, 4, '#62c9b8'); px(g, 10, 4, '#62c9b8'); px(g, 7, 3, '#62c9b8'); px(g, 11, 3, '#62c9b8');
    eyes(g, 5, 7, 7); px(g, 9, 10, '#c4566a'); px(g, 4, 10, '#f39a92'); px(g, 14, 10, '#f39a92');
    px(g, 18, 2 + f * 2, '#9bd35a'); px(g, 17, 3 + f * 2, '#9bd35a');
    feet(g, '#9aa8c4');
  },
  hpguard: (g, f) => {
    const c = '#5fc28a';
    ellipse(g, 9, 9, 8, 8, shade(c, -0.3)); ellipse(g, 9, 8, 8, 7, c); ellipse(g, 9, 7, 6, 5, shade(c, 0.35));
    for (const [x, y] of [[6, 6], [7, 5], [8, 6], [9, 7], [10, 6], [11, 5], [12, 6]]) px(g, x, y, '#b07a3a');
    px(g, 5, 5, '#8a5a24'); px(g, 5, 7, '#8a5a24');
    for (let i = 0; i < 7; i++) px(g, 6 + i, 3 + i, '#e0475a');
    rect(g, 6, 10, 1, 2, EYE); rect(g, 12, 10, 1, 2, EYE); px(g, 9, 13, '#c4566a');
    rect(g, 4, 15, 3, 2 + f, '#e0475a'); rect(g, 12, 15, 3, 3 - f, '#e0475a');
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

/** Helicobacter: a short spiral rod with a tuft of flagella at one end. */
function helico(g: Ctx, c: number, f: number, body: string, dark: string): void {
  for (let i = 0; i < 3; i++) { const y = c - 2 + i * 2; rect(g, c - 9, y + (i === 1 ? f : 0), 3, 1, dark); px(g, c - 10, y - 1 + (i === 1 ? 0 : f), dark); }
  for (let i = 0; i < 6; i++) ellipse(g, c - 5 + i * 2, c + Math.round(Math.sin(i * 1.2 + f * 0.8) * 2), 2, 2, i % 2 ? body : shade(body, 0.12));
  evil(g, c + 1, c - 1, 2);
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

  // Stage 2: esophagus and stomach
  chunk: (g, c, r, f) => {
    bean(g, c, c + 1, r, r - 1, '#d9a066'); ellipse(g, c - r + 1, c + f, 2, 2, '#e8b77d'); ellipse(g, c + r - 1, c + 2, 2, 2, '#c98f55');
    px(g, c + 2, c - 3, '#6cbf4a'); px(g, c + 3, c - 3, '#86d05e'); px(g, c + 3, c - 4, '#6cbf4a');
    px(g, c - 3, c + 3, '#b07a42'); px(g, c + 1, c + 4, '#b07a42'); evil(g, c, c - 1, 2);
  },
  salty: (g, c, _r, f) => {
    rect(g, c - 4, c - 3, 9, 8, '#d6d8e2'); rect(g, c - 4, c - 4, 9, 7, '#f6f6fa'); rect(g, c - 3, c - 4, 7, 1, '#ffffff');
    px(g, c - 5, c - 4 + f, '#ffffff'); px(g, c + 5, c - 2 - f, '#ffffff'); px(g, c + 4, c - 6 + f, '#e6e8f0');
    evil(g, c, c - 2, 2); rect(g, c - 1, c + 2, 3, 1, EYE);
  },
  acid: (g, c, _r, f) => {
    ellipse(g, c, c + 1, 2, 2, '#7fbf3a'); ellipse(g, c, c, 2, 2, '#9bd35a'); px(g, c, c - 3, '#9bd35a'); rect(g, c - 1, c - 2, 3, 1, '#9bd35a');
    px(g, c - 1, c - 1, '#e8ffc0'); px(g, c - 1, c + 1, EYE); px(g, c + 1, c + 1, EYE);
    px(g, c + 3, c - 2 - f, '#d8f5a8');
  },
  germ: (g, c, _r, f) => {
    for (let i = 0; i < 3; i++) { const w = i % 2 === f ? 0 : 1; px(g, c - 8 + w, c - 1 + i, '#c97a30'); px(g, c + 8 - w, c - 1 + i, '#c97a30'); }
    bean(g, c, c, 6, 3, '#f0a050'); px(g, c - 3, c + 2, '#d98a3a'); px(g, c + 4, c + 1, '#d98a3a');
    evil(g, c, c - 1, 2);
  },
  nsaid: (g, c, _r, f) => {
    ellipse(g, c, c + 1, 5, 4, '#d9cfe0'); ellipse(g, c, c, 5, 4, '#f6f0f6'); rect(g, c - 4, c, 9, 1, '#d0c4d6');
    ellipse(g, c + 3, c - 2, 2, 1, '#ffc8dc');
    evil(g, c, c - 3, 2); rect(g, c - 1, c + 2, 3, 1, EYE); px(g, c - 1 - f, c + 3, EYE);
  },
  hp: (g, c, _r, f) => helico(g, c, f, '#d0a84a', '#a8822e'),
  hpres: (g, c, _r, f) => {
    helico(g, c, f, '#9a7ae0', '#6f50b8');
    rect(g, c - 2, c + 3, 5, 4, '#e6e9f2'); rect(g, c, c + 4, 1, 2, '#8a66d0'); rect(g, c - 1, c + 5, 3, 1, '#8a66d0');
  },
  feast: (g, c, _r, f) => {
    ellipse(g, c, c - 1, 7, 5, '#f2c46a'); ellipse(g, c - 3, c - 3, 3, 2, '#c97a3a'); ellipse(g, c + 3, c - 4, 3, 2, '#e8a040'); px(g, c, c - 6, '#6cbf4a'); px(g, c + 1, c - 6, '#86d05e');
    ellipse(g, c, c + 4, 8, 4, '#a83a3a'); rect(g, c - 8, c + 1, 17, 2, '#d0504a'); rect(g, c - 7, c + 1, 15, 1, '#ff8a7a');
    for (let i = 0; i < 3; i++) { px(g, c - 4 + i * 4, c - 9 - ((i + f) % 2), '#ffffff'); px(g, c - 3 + i * 4, c - 11 + ((i + f) % 2), '#f0f0f6'); }
    evil(g, c, c + 3, 3, 3);
  },
  bossReflux: (g, c, r, f) => {
    ellipse(g, c, c + 3, r, r - 3, '#5f9a2a'); ellipse(g, c, c + 2, r, r - 3, '#8fcf48');
    for (let i = 0; i < 5; i++) { const x = c - 8 + i * 4, h = 4 + ((i + f) % 2) * 3 + (i === 2 ? 2 : 0); rect(g, x - 1, c - 4 - h, 3, h + 2, i % 2 ? '#b5e36e' : '#9bd35a'); px(g, x, c - 5 - h, '#e8ffc0'); }
    ellipse(g, c, c + 6, 5, 2 + f, '#2a4a12'); rect(g, c - 3, c + 5, 2, 1, '#ffffff'); rect(g, c + 2, c + 5, 2, 1, '#ffffff');
    evil(g, c, c - 2, 4, 3); crown(g, c, 1);
  },
  bossHp: (g, c, _r, f) => {
    for (let i = 0; i < 4; i++) { const y = c - 4 + i * 3; rect(g, c - 16, y + ((i + f) % 2), 4, 1, '#8a6a22'); px(g, c - 17, y - 1 + f, '#8a6a22'); }
    for (let i = 0; i < 8; i++) ellipse(g, c - 10 + i * 3, c + Math.round(Math.sin(i * 0.9 + f * 0.6) * 4), 4, 4, i % 2 ? '#d0a84a' : '#e0bc62');
    evil(g, c + 1, c - 2, 4, 3); rect(g, c - 2, c + 4, 7, 2, EYE); px(g, c, c + 4, '#ffffff'); px(g, c + 3, c + 4, '#ffffff');
    for (const [x, y] of [[c - 12, c - 9], [c + 12, c - 8], [c + 14, c + 6]]) { ellipse(g, x, y - f, 2, 2, '#e8f6ff'); px(g, x - 1, y - 1 - f, '#ffffff'); }
    crown(g, c, 1);
  },
  bossUlcer: (g, c, r, f) => {
    ellipse(g, c, c + 1, r, r - 3, '#a0323c'); ellipse(g, c, c, r, r - 3, '#d0505a'); ellipse(g, c, c - 1, r - 2, r - 5, '#e07078');
    ellipse(g, c, c + 2, r - 5, r - 7, '#5a1626'); ellipse(g, c, c + 3, r - 8, r - 10, '#e8d8b0');
    for (const [x, d] of [[c - 4, 0], [c + 3, 1]]) { const y = c + 9 + ((d + f) % 2) * 2; rect(g, x, y, 2, 2, '#d0202a'); px(g, x, y - 1, '#d0202a'); px(g, x, y, '#ff8a8a'); }
    evil(g, c, c - 7, 4, 3); crown(g, c, 1);
  },
};

/** Ids that have their own pixel art (for tests: every unit and enemy must). */
export function painted(): { units: string[]; enemies: string[] } { return { units: Object.keys(UNIT_PAINT), enemies: Object.keys(ENEMY_PAINT) }; }

const cache = new Map<string, HTMLCanvasElement>();
export const US = 20;
/** Feet line of every unit sprite, from the canvas top. Draw a unit at (-floor(width / 2), -UNIT_FEET) from its feet. */
export const UNIT_FEET = 20;
const WING = 8;

/** Mythic wings, painted on their own layer behind the body (frame 0 up, frame 1 down). */
function wings(g: Ctx, f: number): void {
  const lift = f ? 1 : -1;
  for (const d of [-1, 1]) {
    const cx = 9 + d * 10, cy = 6 + lift;
    ellipse(g, cx, cy + 1, 5, 3, '#f2a6c2');
    ellipse(g, cx, cy, 5, 3, '#fbd3e2');
    ellipse(g, cx + d, cy - 1, 3, 2, '#fff4f8');
    for (let k = 0; k < 3; k++) rect(g, cx - 3 + k * 2, cy + 2 + (k === 1 ? 1 : 0), 2, 2, '#f2a6c2');
    px(g, cx + d * 5, cy - 2 - lift, '#ffffff');
  }
}

/** Where a skin accessory sits on each unit: top centre of the head in paint coordinates, and how it moves with the frame. */
export const HEAD: Record<string, [number, number, number]> = {
  hair: [9, 2, 0], mucus: [9, 4, 0], cilia: [9, 2, 0], cough: [8, 4, 0], macro: [9, 4, 0], mask: [9, 4, 0], neutro: [9, 4, 0],
  anti: [9, 7, 0], vax: [9, 4, 0], abx: [9, 6, -1], avx: [9, 4, -1], ics: [8, 1, 0], esc: [9, 3, 0], memory: [9, 7, 0], guard: [9, 3, -1],
  saliva: [9, 2, 1], peri: [9, 6, 0], gmucus: [9, 5, 0], gacid: [9, 1, 0], iga: [9, 9, 0], habit: [8, 5, 0], les: [9, 4, 0], lympho: [9, 2, 0],
  screen: [8, 1, 0], erad: [9, 6, -1], ppi: [9, 3, 0], endo: [9, 3, 0], antireflux: [9, 1, 0], mucwall: [9, 1, 0], hpguard: [9, 1, 0],
};
const SKIN_TOP = 8;

type AccPaint = (g: Ctx, x: number, y: number, f: number) => void;
/** Skin accessories: small, cute, drawn on the head before the outline so they look like part of the unit. */
export const ACC_PAINT: Record<string, AccPaint> = {
  sprout: (g, x, y, f) => {
    rect(g, x, y - 3, 1, 3, '#4f9a37');
    rect(g, x - 3, y - 4 - f, 3, 2, '#86d05e'); px(g, x - 3, y - 4 - f, '#c6f0a8');
    rect(g, x + 1, y - 5 + f, 3, 2, '#86d05e'); px(g, x + 3, y - 5 + f, '#c6f0a8');
  },
  star: (g, x, y, f) => {
    const sx = x + 3, sy = y - 1 - f;
    rect(g, sx - 2, sy, 5, 1, '#ffd24a'); rect(g, sx, sy - 2, 1, 5, '#ffd24a');
    px(g, sx - 1, sy - 1, '#ffe27a'); px(g, sx + 1, sy - 1, '#ffe27a'); px(g, sx - 1, sy + 1, '#f2b830'); px(g, sx + 1, sy + 1, '#f2b830'); px(g, sx, sy, '#ffffff');
  },
  bow: (g, x, y, f) => {
    const bx = x + 2, by = y - 1;
    rect(g, bx - 3, by - 1 - f, 3, 3, '#ff7aa8'); rect(g, bx + 1, by - 1 - f, 3, 3, '#ff7aa8');
    px(g, bx - 3, by - 1 - f, '#ffc2d8'); px(g, bx + 3, by - 1 - f, '#ffc2d8'); rect(g, bx, by - 1, 1, 2, '#e0477f');
    px(g, bx - 1, by + 2, '#e0477f'); px(g, bx + 1, by + 2, '#e0477f');
  },
  nurse: (g, x, y) => {
    rect(g, x - 3, y - 4, 7, 3, '#ffffff'); rect(g, x - 4, y - 1, 9, 1, '#dfe8f0');
    rect(g, x - 1, y - 3, 3, 1, '#e0475a'); rect(g, x, y - 4, 1, 3, '#e0475a');
  },
  cat: (g, x, y, f) => {
    for (const [ex, tw] of [[x - 3, 0], [x + 3, f]]) {
      px(g, ex + tw, y - 5, '#f0a050'); rect(g, ex - 1, y - 4, 3, 1, '#f0a050'); rect(g, ex - 2, y - 3, 5, 2, '#f0a050'); px(g, ex, y - 3, '#ffb8c8'); px(g, ex, y - 4, '#ffd0dc');
    }
  },
  party: (g, x, y, f) => {
    rect(g, x - 2, y - 2, 5, 2, '#5bc0ff'); rect(g, x - 1, y - 4, 3, 2, '#ff7aa8'); rect(g, x, y - 5, 1, 1, '#5bc0ff');
    px(g, x - 1, y - 2, '#ffd24a'); px(g, x + 1, y - 3, '#ffd24a');
    rect(g, x - 1, y - 7 - f, 2, 2, '#ffffff');
  },
  bear: (g, x, y) => {
    ellipse(g, x - 4, y - 1, 2, 2, '#9a6a42'); ellipse(g, x + 4, y - 1, 2, 2, '#9a6a42');
    px(g, x - 4, y - 1, '#f3b8a0'); px(g, x + 4, y - 1, '#f3b8a0');
  },
  bunny: (g, x, y, f) => {
    rect(g, x - 4, y - 8, 3, 7, '#ffffff'); rect(g, x - 3, y - 7, 1, 5, '#ffb8d0');
    rect(g, x + 2, y - 8 + f * 2, 3, 7 - f * 2, '#ffffff'); rect(g, x + 3, y - 7 + f * 2, 1, 5 - f * 2, '#ffb8d0');
    rect(g, x - 4, y - 1, 9, 1, '#ff9fc2');
  },
  flower: (g, x, y, f) => {
    rect(g, x - 5, y - 1, 11, 1, '#6cbf4a');
    const cols = ['#ff8fb0', '#ffffff', '#c9a6ff'];
    [-4, 0, 4].forEach((dx, i) => {
      const fx = x + dx, fy = y - 2 - (i === 1 ? f : 0), c = cols[i];
      px(g, fx - 1, fy, c); px(g, fx + 1, fy, c); px(g, fx, fy - 1, c); px(g, fx, fy + 1, c); px(g, fx, fy, '#ffd24a');
    });
  },
  chick: (g, x, y, f) => {
    const cy = y - 3 - f;
    ellipse(g, x, cy, 3, 2, '#ffd94a'); px(g, x - 2, cy, '#f2b830');
    px(g, x + 1, cy - 1, '#33243f'); px(g, x + 3, cy, '#ff9a3a'); px(g, x - 1, cy - 2, '#fff3b0');
  },
  heart: (g, x, y, f) => {
    for (const [d, w] of [[-1, 0], [1, f]]) {
      const tx = x + d * 3 + d * w, ty = y - 5;
      px(g, x + d * 2, y - 1, '#5a4a63'); px(g, x + d * 2 + d * w, y - 2, '#5a4a63'); px(g, tx, y - 3, '#5a4a63');
      px(g, tx - 1, ty, '#ff5a7a'); px(g, tx + 1, ty, '#ff5a7a'); rect(g, tx - 1, ty + 1, 3, 1, '#ff5a7a'); px(g, tx, ty + 2, '#ff5a7a'); px(g, tx - 1, ty, '#ffb0c0');
    }
  },
  wizard: (g, x, y, f) => {
    rect(g, x - 5, y - 1, 11, 1, '#4a2b80');
    rect(g, x - 3, y - 3, 7, 2, '#7a4fc4'); rect(g, x - 2, y - 5, 5, 2, '#7a4fc4'); rect(g, x - 1, y - 7, 3, 2, '#7a4fc4'); px(g, x + 1 + f, y - 8, '#7a4fc4');
    rect(g, x - 3, y - 2, 7, 1, '#ffd24a'); px(g, x, y - 5, '#fff3b0'); px(g, x - 1, y - 6, '#9f7ae0');
  },
  devil: (g, x, y, f) => {
    for (const d of [-1, 1]) {
      const hx = x + d * 4;
      rect(g, hx - (d < 0 ? 1 : 0), y - 3, 2, 2, '#e0475a'); px(g, hx + d, y - 4, '#e0475a'); px(g, hx + d, y - 5 - f, '#ff8a8a');
    }
    px(g, x + 5, y - 6 + f, '#ffffff');
  },
  chef: (g, x, y, f) => {
    rect(g, x - 3, y - 2, 7, 2, '#ffffff'); rect(g, x - 3, y - 1, 7, 1, '#dfe8f0');
    ellipse(g, x - 2, y - 4 - f, 2, 2, '#ffffff'); ellipse(g, x + 2, y - 4, 2, 2, '#ffffff'); ellipse(g, x, y - 5, 2, 2, '#ffffff');
    px(g, x - 1, y - 6, '#f0f4f8');
  },
};

/** Unit sprite. The tier decides the extras baked in: a coloured rim from hero up, wings for mythic. acc adds a skin accessory. */
export function unitSprite(id: string, f: number, acc = ''): HTMLCanvasElement {
  const key = 'u' + id + f + acc;
  let c = cache.get(key);
  if (!c) {
    const T = TIER_LOOK[UNIT[id] ? UNIT[id].tier : 0], wx = T.wings ? WING : 0, top = acc && ACC_PAINT[acc] ? SKIN_TOP : 0;
    const w = US + 3 + 2 * wx, h = US + 3 + top;
    const m = makeCanvas(w, h);
    if (T.wings) { const wl = makeCanvas(w, h); wl.g.translate(2 + wx, 2 + top); wings(wl.g, f); softOutline(wl.c); m.g.drawImage(wl.c, 0, 0); }
    const b = makeCanvas(w, h);
    b.g.translate(2 + wx, 2 + top);
    (UNIT_PAINT[id] || UNIT_PAINT.hair)(b.g, f);
    if (top) { const hd = HEAD[id] || [9, 4, 0]; ACC_PAINT[acc](b.g, hd[0], hd[1] + f * hd[2], f); }
    softOutline(b.c);
    m.g.drawImage(b.c, 0, 0);
    if (T.rim) outline(m.c, T.rim);
    m.c.dataset.feet = String(UNIT_FEET + top);
    c = m.c; cache.set(key, c);
  }
  return c;
}

/** White silhouette of a unit, for attack flashes and the shine sweep. */
export function unitFlash(id: string, f: number, acc = ''): HTMLCanvasElement {
  const key = 'uw' + id + f + acc;
  let c = cache.get(key);
  if (!c) {
    const src = unitSprite(id, f, acc), m = makeCanvas(src.width, src.height);
    m.g.drawImage(src, 0, 0); m.g.globalCompositeOperation = 'source-in'; m.g.fillStyle = '#ffffff'; m.g.fillRect(0, 0, src.width, src.height);
    m.c.dataset.feet = src.dataset.feet || String(UNIT_FEET);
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
export function unitIcon(id: string, acc = ''): string { const k = 'u' + id + acc; let u = urls.get(k); if (!u) { u = unitSprite(id, 0, acc).toDataURL(); urls.set(k, u); } return u; }
export function enemyIcon(id: string, r: number): string { let u = urls.get('e' + id); if (!u) { u = enemySprite(id, r, 0).toDataURL(); urls.set('e' + id, u); } return u; }

function rr(g: Ctx, x: number, y: number, w: number, h: number, col: string): void { rect(g, x + 1, y, w - 2, h, col); rect(g, x, y + 1, w, h - 2, col); }

/** Stage 2 tissue: folds of the gullet, the junction line and sphincter, gastric folds (rugae), the pyloric muscle rings. */
function stomachDecor(g: Ctx, z: number, L: Layout, hi: string, lo: string): void {
  const vw = L.vw, vh = L.vh;
  if (z === 0) {
    // esophagus: long mucosal folds running down the tube
    for (let x = 3; x < vw; x += 11) for (let y = 0; y < vh; y++) {
      const w = Math.round(Math.sin(y * 0.06 + x) * 1.5);
      rect(g, x + w, y, 3, 1, hi); px(g, x + w + 3, y, lo);
    }
  } else if (z === 1) {
    // junction: pale gullet lining above a zig-zag line, the sphincter band, red stomach lining with gastric pits below
    const zy = Math.round(vh * 0.32);
    rect(g, 0, 0, vw, zy, shade(hi, 0.18));
    for (let x = 0; x < vw; x++) rect(g, x, zy + Math.abs((x % 12) - 6) - 3, 1, 2, '#fff2ea');
    rect(g, 0, zy + 8, vw, 7, lo); rect(g, 0, zy + 8, vw, 1, shade(hi, 0.3));
    const n = Math.round((vw * vh) / 300);
    for (let i = 0; i < n; i++) px(g, Math.floor(hash2(i, 4, 11) * vw), zy + 16 + Math.floor(hash2(i, 5, 11) * Math.max(1, vh - zy - 16)), lo);
  } else if (z === 2) {
    // stomach body: thick wavy folds (rugae)
    for (let y0 = 6, k = 0; y0 < vh; y0 += 21, k++) for (let x = 0; x < vw; x++) {
      const y = y0 + Math.round(Math.sin(x * 0.06 + k * 1.7) * 5);
      rect(g, x, y, 1, 6, hi); px(g, x, y, shade(hi, 0.3)); rect(g, x, y + 6, 1, 2, lo);
    }
  } else {
    // pylorus: rings of circular muscle, and the velvety lining of the duodenum starting at the bottom
    for (let y = 8; y < vh; y += 16) { rect(g, 0, y, vw, 6, lo); rect(g, 0, y, vw, 1, shade(hi, 0.25)); }
    for (let x = 0; x < vw; x += 3) { const h = 3 + Math.floor(hash2(x, 9, 13) * 4); rect(g, x, vh - h, 2, h, hi); px(g, x, vh - h, shade(hi, 0.35)); }
  }
}

/** Zone-specific tissue around the board. It tells the player which part of the body this is. */
function wallDecor(g: Ctx, stage: string, z: number, L: Layout, hi: string, lo: string): void {
  const vw = L.vw, vh = L.vh;
  if (stage === 'stomach') { stomachDecor(g, z, L, hi, lo); return; }
  if (z === 0) {
    // nasal conchae: shelves reaching in from alternating sides
    for (let y = 8, k = 0; y < vh; y += 27, k++) {
      const w = Math.round(vw * 0.64), x = k % 2 ? vw - w : 0;
      rr(g, x - 2, y, w + 4, 9, lo); rr(g, x - 2, y, w + 4, 8, hi); rect(g, x + 3, y + 1, w - 6, 1, shade(hi, 0.35));
    }
  } else if (z === 1) {
    // pharynx muscle bands, the epiglottis leaf and the white vocal folds
    for (let x = 4, k = 0; x < vw; x += 17, k++) { rect(g, x, 0, 7, vh, hi); rect(g, x + 6, 0, 1, vh, lo); }
    const ex = L.ox + 60, ey = Math.max(16, L.oy + 14);
    ellipse(g, ex, ey + 1, 15, 8, lo); ellipse(g, ex, ey, 15, 8, shade(hi, 0.2)); rect(g, ex - 2, ey + 6, 5, 9, shade(hi, 0.2));
    for (let i = 0; i < 14; i++) { rect(g, L.ox + 106 + i, ey - 8 + i, 3, 2, '#fff6f0'); rect(g, L.ox + 160 - i, ey - 8 + i, 3, 2, '#fff6f0'); }
  } else if (z === 2) {
    // tracheal cartilage rings
    for (let y = 6; y < vh; y += 29) { rect(g, 0, y, vw, 10, '#f3e6d8'); rect(g, 0, y, vw, 1, '#ffffff'); rect(g, 0, y + 9, vw, 1, '#d2bca6'); rect(g, 0, y + 10, vw, 2, lo); }
  } else {
    // alveoli: thin-walled bubbles wrapped in capillaries
    const n = Math.round((vw * vh) / 620);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(hash2(i, 1, 7) * vw), y = Math.floor(hash2(i, 2, 7) * vh), r = 5 + Math.floor(hash2(i, 3, 7) * 5);
      ellipse(g, x, y, r, r, lo); ellipse(g, x, y, r - 1, r - 1, shade(hi, 0.12)); rect(g, x - 2, y - r + 2, 2, 1, '#ffffff');
    }
    for (let x = 0; x < vw; x++) {
      px(g, x, Math.round(vh * 0.2 + Math.sin(x * 0.11) * 5), '#d0505a'); px(g, x, Math.round(vh * 0.2 + 3 + Math.sin(x * 0.11 + 1) * 5), '#6c8df0');
      px(g, x, Math.round(vh * 0.93 + Math.sin(x * 0.09) * 4), '#d0505a');
    }
  }
}

function board(g: Ctx, stage: string, z: number, P: ZoneDef): void {
  const t = 9;
  g.fillStyle = 'rgba(30,14,30,0.3)';
  g.fillRect(PX0 - t + 2, PY0 - t + 3, PW + 2 * t, PH + 2 * t);
  rect(g, PX0 - t, 14, 2 * t, PY0 - 14, P.edge);
  rect(g, PX0 - t, PY0 - t, PW + 2 * t, PH + 2 * t, P.edge);
  rect(g, PX0 - t + 1, PY0 - t + 1, PW + 2 * t - 2, PH + 2 * t - 2, P.lumen);
  rect(g, PX0 - t + 1, 15, 2 * t - 2, PY0 - 15, P.lumen);
  rect(g, PX0 - t + 1, PY0 - t + 1, PW + 2 * t - 2, 2, shade(P.lumen, -0.07));
  rect(g, PX0 - t + 1, PY0 + PH + t - 3, PW + 2 * t - 2, 2, shade(P.lumen, 0.4));
  rect(g, PX0 + t, PY0 + t, PW - 2 * t, PH - 2 * t, P.edge);
  rect(g, PX0 + t + 1, PY0 + t + 1, PW - 2 * t - 2, PH - 2 * t - 2, P.floor);
  rect(g, PX0 + t + 1, PY0 + t + 1, PW - 2 * t - 2, 2, shade(P.floor, 0.22));
  if (stage === 'airway' && z === 0) for (const y of [17, 23, 29]) { rect(g, PX0 - t + 1, y, 4, 1, '#5d3b22'); rect(g, PX0 + t - 5, y + 3, 4, 1, '#5d3b22'); }
  for (let i = 0; i < COLS * ROWS; i++) {
    const p = cellCenter(i);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(p.x - 11, p.y - 10, 22, 20); g.fillRect(p.x - 10, p.y - 11, 20, 22);
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(p.x - 10, p.y - 11, 20, 1);
    g.fillStyle = 'rgba(70,24,48,0.2)'; g.fillRect(p.x - 10, p.y + 10, 20, 1);
  }
}

/** Full-window scene for a zone: tissue wall, zone decor and the board (ring, island, tiles) at the layout offset. */
export function buildScene(stage: string, z: number, L: Layout): HTMLCanvasElement {
  const P = stageOf(stage).zones[z], { c, g } = makeCanvas(L.vw, L.vh);
  const hi = shade(P.wall, 0.15), lo = shade(P.wall, -0.14);
  rect(g, 0, 0, L.vw, L.vh, P.wall);
  wallDecor(g, stage, z, L, hi, lo);
  for (let y = 0; y < L.vh; y += 2) for (let x = (y % 4) / 2; x < L.vw; x += 2) {
    const h = hash2(x, y, z + 3);
    if (h < 0.06) px(g, x, y, lo); else if (h > 0.96) px(g, x, y, hi);
  }
  g.fillStyle = 'rgba(32,20,44,0.24)';
  g.fillRect(0, 0, L.vw, L.vh);
  g.translate(L.ox, L.oy);
  board(g, stage, z, P);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

// Anatomy map of the airway: nose, pharynx and larynx, trachea and bronchi, alveoli.
export const MAP_ANCHOR: number[][] = [[30, 14], [60, 31], [60, 54], [27, 71]];
export const MAP_LABELS: { t: string; x: number; y: number; a: CanvasTextAlign }[] = [
  { t: '코안', x: 72, y: 13, a: 'left' }, { t: '인두·후두', x: 72, y: 33, a: 'left' }, { t: '기관·기관지', x: 50, y: 57, a: 'right' }, { t: '폐포', x: 60, y: 78, a: 'center' },
];
export const MAP_PATH: number[][] = [[1, 20], [12, 20], [30, 14], [56, 17], [60, 30], [60, 44], [60, 58], [44, 65], [27, 71]];

/** Anatomy map of a stage: zone anchors, labels, the route the run intro draws, and when each label lights up along it. */
export interface MapDef { anchor: number[][]; labels: { t: string; x: number; y: number; a: CanvasTextAlign }[]; path: number[][]; th: number[]; }
const MAPS: Record<string, MapDef> = {
  airway: { anchor: MAP_ANCHOR, labels: MAP_LABELS, path: MAP_PATH, th: [0.2, 0.48, 0.7, 0.96] },
  // esophagus down the left, the sphincter at the junction, the J-shaped stomach, the pylorus and the start of the duodenum
  stomach: {
    anchor: [[30, 16], [42, 36], [70, 50], [104, 58]],
    labels: [{ t: '식도', x: 37, y: 10, a: 'left' }, { t: '위 입구', x: 36, y: 44, a: 'right' }, { t: '위 몸통', x: 70, y: 53, a: 'center' }, { t: '유문', x: 104, y: 50, a: 'center' }],
    path: [[30, 0], [30, 12], [30, 26], [34, 31], [42, 36], [54, 42], [68, 50], [84, 57], [96, 58], [104, 58], [111, 60], [111, 72], [100, 73]],
    th: [0.1, 0.3, 0.51, 0.78],
  },
};
export function mapOf(stage: string): MapDef { return MAPS[stage] || MAPS.airway; }

function stomachPart(g: Ctx, part: number, lum: string, edge: string): void {
  if (part === 0) {
    rect(g, 25, 0, 10, 28, edge); rect(g, 26, 0, 8, 28, lum);
    for (let y = 28; y < 37; y++) { const o = Math.round((y - 28) * 1.2); rect(g, 25 + o, y, 10, 1, edge); rect(g, 26 + o, y, 8, 1, lum); }
    for (let y = 3; y < 26; y += 4) rect(g, 29, y, 1, 2, edge);
  } else if (part === 1) {
    ellipse(g, 52, 31, 12, 9, edge); ellipse(g, 52, 31, 11, 8, lum);
    rect(g, 38, 33, 3, 6, edge);
  } else if (part === 2) {
    ellipse(g, 70, 50, 22, 15, edge); ellipse(g, 70, 50, 21, 14, lum);
    for (let k = 0; k < 3; k++) for (let x = 56; x < 85; x++) px(g, x, 45 + k * 5 + Math.round(Math.sin(x * 0.45 + k) * 1.2), edge);
  } else {
    ellipse(g, 94, 58, 10, 7, edge);
    rect(g, 106, 54, 8, 7, edge); rect(g, 108, 54, 7, 21, edge); rect(g, 96, 70, 19, 6, edge);
    ellipse(g, 94, 58, 9, 6, lum);
    rect(g, 106, 55, 7, 5, lum); rect(g, 109, 55, 5, 19, lum); rect(g, 97, 71, 17, 4, lum);
    rect(g, 102, 53, 4, 10, edge);
  }
}

function mapPart(g: Ctx, part: number, lum: string, edge: string): void {
  if (part === 0) {
    rr(g, 8, 4, 50, 21, edge); rr(g, 9, 5, 48, 19, lum);
    rect(g, 1, 16, 9, 8, edge); rect(g, 1, 17, 10, 6, lum);
    for (let k = 0; k < 3; k++) rect(g, 24, 8 + k * 5, 30, 2, edge);
    px(g, 3, 17, edge); px(g, 5, 22, edge); px(g, 7, 17, edge);
  } else if (part === 1) {
    rect(g, 54, 14, 12, 34, edge); rect(g, 55, 15, 10, 33, lum); rect(g, 54, 15, 2, 8, lum);
    for (let i = 0; i < 10; i++) rect(g, 66 + i, 34 + Math.round(i * 1.5), 2, 3, edge);
    rect(g, 56, 37, 6, 1, edge); px(g, 62, 36, edge); px(g, 63, 35, edge);
    for (let i = 0; i < 3; i++) { rect(g, 56 + i, 42 + i, 1, 2, edge); rect(g, 63 - i, 42 + i, 1, 2, edge); }
  } else if (part === 2) {
    rect(g, 56, 48, 8, 13, edge); rect(g, 57, 48, 6, 13, lum);
    for (const y of [50, 53, 56]) rect(g, 57, y, 6, 1, edge);
    for (let i = 0; i < 13; i++) { const dx = Math.round(i * 1.9), dy = Math.round(i * 0.75); rect(g, 55 - dx, 59 + dy, 4, 4, edge); rect(g, 61 + dx, 59 + dy, 4, 4, edge); }
    for (let i = 0; i < 13; i++) { const dx = Math.round(i * 1.9), dy = Math.round(i * 0.75); rect(g, 56 - dx, 60 + dy, 2, 2, lum); rect(g, 62 + dx, 60 + dy, 2, 2, lum); }
  } else {
    for (const [x, y] of [[24, 72], [30, 75], [19, 75], [27, 68], [35, 72], [96, 72], [90, 75], [101, 75], [93, 68], [85, 72]]) { ellipse(g, x, y, 3, 3, edge); ellipse(g, x, y, 2, 2, lum); }
    px(g, 22, 77, '#e0607f'); px(g, 33, 77, '#6c8df0'); px(g, 98, 77, '#e0607f'); px(g, 88, 77, '#6c8df0');
  }
}
/** z 0..3 lights one zone, 4 lights all of them. */
export function mapSprite(z: number, stage = 'airway'): HTMLCanvasElement {
  const key = 'map' + stage + z;
  let c = cache.get(key);
  if (!c && stage === 'stomach') {
    const m = makeCanvas(MAP_W, MAP_H), g = m.g;
    g.fillStyle = 'rgba(24,18,34,0.62)';
    g.fillRect(1, 0, MAP_W - 2, MAP_H); g.fillRect(0, 1, 1, MAP_H - 2); g.fillRect(MAP_W - 1, 1, 1, MAP_H - 2);
    for (const part of [2, 3, 0, 1]) { const lit = z === 4 || z === part; stomachPart(g, part, lit ? '#ffe9dc' : '#9c7d83', lit ? '#f1cf8b' : '#5e3f4a'); }
    c = m.c; cache.set(key, c);
  }
  if (!c) {
    const m = makeCanvas(MAP_W, MAP_H), g = m.g;
    g.fillStyle = 'rgba(24,18,34,0.62)';
    g.fillRect(1, 0, MAP_W - 2, MAP_H); g.fillRect(0, 1, 1, MAP_H - 2); g.fillRect(MAP_W - 1, 1, 1, MAP_H - 2);
    ellipse(g, 32, 67, 26, 12, '#4a2f3e'); ellipse(g, 90, 67, 26, 12, '#4a2f3e');
    for (const part of [3, 2, 0, 1]) { const lit = z === 4 || z === part; mapPart(g, part, lit ? '#ffe9dc' : '#9c7d83', lit ? '#f1cf8b' : '#5e3f4a'); }
    c = m.c; cache.set(key, c);
  }
  return c;
}

const ICON_PAINT: Record<string, (g: Ctx) => void> = {
  up: g => { rect(g, 5, 1, 2, 1, '#ffe27a'); rect(g, 4, 2, 4, 1, '#ffe27a'); rect(g, 3, 3, 6, 1, '#ffe27a'); rect(g, 2, 4, 8, 1, '#ffe27a'); rect(g, 4, 5, 4, 6, '#f2c14e'); rect(g, 4, 5, 1, 6, '#ffe27a'); },
  dice: g => { rr(g, 1, 1, 10, 10, '#fff6ee'); rect(g, 1, 9, 10, 2, '#d9cfc4'); for (const [x, y] of [[3, 3], [8, 3], [5, 5], [3, 8], [8, 8]]) rect(g, x, y, 2, 2, '#e0475a'); },
  star: g => { rect(g, 5, 0, 2, 12, '#ff9fb0'); rect(g, 0, 5, 12, 2, '#ff9fb0'); rect(g, 3, 3, 6, 6, '#ffc2cc'); rect(g, 4, 2, 4, 8, '#ffc2cc'); rect(g, 2, 4, 8, 4, '#ffc2cc'); rect(g, 5, 5, 2, 2, '#ffffff'); },
  chest: g => { rr(g, 0, 4, 12, 8, '#9a5a24'); rect(g, 0, 4, 12, 3, '#d9944a'); rect(g, 1, 3, 10, 1, '#e8a85a'); rect(g, 0, 7, 12, 1, '#6a3a14'); rect(g, 2, 4, 1, 8, '#ffd24a'); rect(g, 9, 4, 1, 8, '#ffd24a'); rect(g, 5, 6, 2, 3, '#ffe27a'); px(g, 5, 7, '#7a4a1e'); rect(g, 1, 4, 3, 1, '#ffd8a0'); },
  ribbon: g => { rect(g, 0, 3, 5, 5, '#ff7aa8'); rect(g, 7, 3, 5, 5, '#ff7aa8'); rect(g, 5, 4, 2, 3, '#e0477f'); rect(g, 3, 8, 2, 3, '#e0477f'); rect(g, 7, 8, 2, 3, '#e0477f'); rect(g, 1, 4, 2, 1, '#ffc2d8'); rect(g, 8, 4, 2, 1, '#ffc2d8'); },
  swords: g => { for (let i = 0; i < 8; i++) { px(g, 2 + i, 1 + i, '#e6eef5'); px(g, 9 - i, 1 + i, '#cfd8e2'); } rect(g, 1, 8, 3, 1, '#ffd24a'); rect(g, 8, 8, 3, 1, '#ffd24a'); rect(g, 1, 9, 2, 2, '#9a5a24'); rect(g, 9, 9, 2, 2, '#9a5a24'); },
  lock: g => { rect(g, 3, 1, 6, 1, '#c9d2da'); rect(g, 2, 2, 1, 4, '#c9d2da'); rect(g, 9, 2, 1, 4, '#c9d2da'); rr(g, 1, 5, 10, 7, '#f2c14e'); rect(g, 1, 5, 10, 2, '#ffe27a'); rect(g, 5, 7, 2, 3, '#7a4a1e'); },
  check: g => { for (let i = 0; i < 4; i++) rect(g, 1 + i, 5 + i, 2, 2, '#7fdcca'); for (let i = 0; i < 6; i++) rect(g, 5 + i, 8 - i, 2, 2, '#7fdcca'); },
  cal: g => { rr(g, 0, 2, 12, 10, '#fff6ee'); rect(g, 0, 2, 12, 3, '#e0475a'); px(g, 3, 1, '#7a6a7a'); px(g, 8, 1, '#7a6a7a'); for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) rect(g, 1 + k * 3, 6 + r * 3, 2, 2, r === 1 && k === 2 ? '#7fdcca' : '#d9cfc4'); },
  money: g => { rr(g, 0, 2, 12, 9, '#7fdcca'); rect(g, 0, 2, 12, 2, '#b8f0e4'); rect(g, 2, 5, 8, 1, '#2f7a6c'); rect(g, 2, 7, 6, 1, '#2f7a6c'); rect(g, 8, 7, 2, 3, '#ffd24a'); },
  merge: g => { rect(g, 0, 8, 3, 3, '#b9c0cc'); rect(g, 9, 8, 3, 3, '#b9c0cc'); rect(g, 4, 8, 4, 3, '#6fb3f2'); rect(g, 5, 0, 2, 1, '#ffe27a'); rect(g, 4, 1, 4, 1, '#ffe27a'); rect(g, 3, 2, 6, 1, '#ffe27a'); rect(g, 5, 3, 2, 4, '#f2c14e'); rect(g, 5, 3, 1, 4, '#ffe27a'); },
  book: g => { rr(g, 1, 1, 10, 11, '#7fdcca'); rect(g, 1, 2, 2, 9, '#3f9c8c'); rect(g, 5, 4, 4, 1, '#17302b'); rect(g, 5, 6, 4, 1, '#17302b'); rect(g, 5, 8, 3, 1, '#17302b'); },
};
export function uiIcon(name: string): string {
  let u = urls.get('i' + name);
  if (!u) {
    const m = makeCanvas(14, 14);
    m.g.translate(1, 1); (ICON_PAINT[name] || ICON_PAINT.star)(m.g); m.g.setTransform(1, 0, 0, 1, 0, 0);
    softOutline(m.c);
    u = m.c.toDataURL(); urls.set('i' + name, u);
  }
  return u;
}
