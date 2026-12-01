// Unit art rules (docs/GUIDE.md §1.1): every unit is its own character. These tests keep new units from sliding back
// into one shared body with small differences. ART_DUMP=1 npx vitest run tests/art.test.ts prints every grid.
import { describe, expect, it } from 'vitest';
import { UNIT } from '../src/data/defs';
import { UH, UNIT_ART, UW, artProblems, unitGrid } from '../src/view/units';
declare const process: { env: Record<string, string | undefined> };

const ids = Object.keys(UNIT);
const solid = (id: string, f = 0): boolean[] => unitGrid(id, f).join('').split('').map(c => c !== '.');
/** Share of the combined area that two silhouettes have in common (1 = same shape). */
function overlap(a: boolean[], b: boolean[]): number {
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] && b[i]) both++; if (a[i] || b[i]) any++; }
  return any ? both / any : 1;
}
/** Largest silhouette overlap allowed between two units. The old bean-shaped units overlapped by 0.8 or more. */
const MAX_OVERLAP = 0.7;

describe('unit art keeps every unit its own character', () => {
  it('has a clean grid, a full palette, a head spot and a shape phrase for every unit', () => {
    expect(artProblems()).toEqual([]);
    for (const id of ids) expect(UNIT_ART[id], id).toBeTruthy();
    for (const id of ids) { const g = unitGrid(id, 0); expect(g.length).toBe(UH); expect(g.every(r => r.length === UW), id).toBe(true); }
  });
  it('gives every unit a silhouette of its own', () => {
    const close: string[] = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const o = overlap(solid(ids[i]), solid(ids[j]));
      if (o > MAX_OVERLAP) close.push(ids[i] + ' / ' + ids[j] + ' ' + o.toFixed(2));
    }
    expect(close).toEqual([]);
  });
  it('names a different shape for every unit', () => {
    const shapes = ids.map(id => UNIT_ART[id].shape);
    expect(new Set(shapes).size).toBe(shapes.length);
  });
  it('stands on the ground, fills its cell and moves between the two frames', () => {
    for (const id of ids) {
      const g = unitGrid(id, 0), n = solid(id).filter(Boolean).length;
      expect(g[UH - 1].replace(/[.]/g, '').length, id + ' feet').toBeGreaterThan(0);
      expect(n, id + ' size').toBeGreaterThan(90);
      expect(unitGrid(id, 1).join(''), id + ' frame 2').not.toBe(g.join(''));
    }
  });
  it('does not reuse one main colour inside a tier of a stage', () => {
    const main = (id: string): string => {
      const count: Record<string, number> = {};
      for (const ch of unitGrid(id, 0).join('')) if (ch !== '.') count[ch] = (count[ch] || 0) + 1;
      const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
      return UNIT_ART[id].pal[top] || top;
    };
    const seen = new Map<string, string>();
    for (const id of ids) {
      const key = UNIT[id].tier + ':' + main(id) + ':' + (Object.keys(UNIT).indexOf(id) < 15 ? 1 : 2), other = seen.get(key);
      expect(other, id + ' shares its main colour with ' + other).toBeUndefined();
      seen.set(key, id);
    }
  });
});

if (process.env.ART_DUMP) {
  const only = process.env.ART_DUMP === '1' ? ids : process.env.ART_DUMP.split(',').filter(id => UNIT_ART[id]);
  let out = '';
  for (const id of only) {
    const a = unitGrid(id, 0), b = unitGrid(id, 1);
    out += '\n== ' + id + ' (' + UNIT_ART[id].shape + ')\n' + a.map((r, y) => String(y).padStart(2) + ' ' + r + '   ' + b[y]).join('\n') + '\n';
  }
  const pairs: [number, string][] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.push([overlap(solid(ids[i]), solid(ids[j])), ids[i] + '/' + ids[j]]);
  out += '\nclosest: ' + pairs.sort((a, b) => b[0] - a[0]).slice(0, 8).map(p => p[1] + ' ' + p[0].toFixed(2)).join(', ');
  console.log(out);
}
