import { describe, expect, it } from 'vitest';
import { BOARD_W, MAP_H, MAP_W, computeLayout } from '../src/view/layout';

const DEVICES: [string, number, number, number][] = [
  ['iPhone SE', 375, 667, 2], ['iPhone 15', 393, 852, 3], ['iPhone Pro Max', 430, 932, 3], ['Galaxy', 360, 800, 3], ['Pixel', 412, 915, 2.625],
  ['iPad portrait', 768, 1024, 2], ['iPad landscape', 1024, 768, 2], ['phone landscape', 844, 390, 3],
  ['small landscape', 667, 375, 2], ['laptop', 1280, 720, 1], ['macbook', 1440, 900, 2], ['desktop', 1920, 1080, 1], ['square window', 800, 800, 1],
];

describe('layout', () => {
  for (const [name, w, h, dpr] of DEVICES) {
    it('fits ' + name, () => {
      const L = computeLayout(w, h, dpr, 48, 100);
      expect(Number.isInteger(L.s)).toBe(true);
      expect(L.s).toBeGreaterThanOrEqual(1);
      expect(L.vw).toBeGreaterThanOrEqual(BOARD_W);
      expect(L.ox).toBeGreaterThanOrEqual(0);
      expect(L.ox + BOARD_W).toBeLessThanOrEqual(L.vw);
      // the enemy loop (board rows 39..181) stays between the top and bottom HUD
      expect(L.oy + 39).toBeGreaterThanOrEqual(L.top);
      expect(L.oy + 181).toBeLessThanOrEqual(L.vh - L.bottom + 1);
      // the anatomy map stays on screen
      expect(L.mx).toBeGreaterThanOrEqual(0);
      expect(L.mx + MAP_W).toBeLessThanOrEqual(L.vw);
      expect(L.my + MAP_H).toBeLessThanOrEqual(L.vh);
      if (L.wide) expect(L.mx + MAP_W).toBeLessThanOrEqual(L.ox + 8);
      else expect(L.my + MAP_H).toBeLessThanOrEqual(L.oy + 44);
    });
  }
  it('uses the wide layout on desktops and the tall one on phones', () => {
    expect(computeLayout(1440, 900, 2, 48, 100).wide).toBe(true);
    expect(computeLayout(393, 852, 3, 48, 100).wide).toBe(false);
  });
});
