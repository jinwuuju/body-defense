// Responsive layout. The battlefield keeps a fixed 180x196 board space; the logical canvas grows to fill the window
// at an integer pixel scale, and the board is placed inside it. Pure maths so it can be unit-tested.
export const BOARD_W = 180, BOARD_H = 196, MAP_W = 124, MAP_H = 80;
export interface Layout {
  s: number; u: number; vw: number; vh: number; ox: number; oy: number; wide: boolean;
  mx: number; my: number; top: number; bottom: number;
}

/** cssW/cssH: window size, dpr: device pixel ratio, topCss/bottomCss: space the overlaid HUD needs at the top and bottom. */
export function computeLayout(cssW: number, cssH: number, dpr: number, topCss: number, bottomCss: number): Layout {
  const dw = Math.max(1, Math.round(cssW * dpr)), dh = Math.max(1, Math.round(cssH * dpr));
  const sP = Math.max(1, Math.floor(Math.min(dw / BOARD_W, dh / 330)));
  const sW = Math.floor(Math.min(dw / 440, dh / 240));
  const wide = dw / dh > 1.15 && sW >= 1 && sW >= sP;
  const s = wide ? sW : sP, u = s / dpr;
  const vw = Math.ceil(dw / s), vh = Math.ceil(dh / s);
  const top = Math.ceil(topCss / u), bottom = Math.ceil(bottomCss / u);
  const ox = Math.floor((vw - BOARD_W) / 2);
  let oy: number, mx: number, my: number;
  if (wide) {
    oy = Math.round((top + vh - bottom) / 2 - 110);
    oy = Math.max(top - 36, Math.min(oy, vh - 187 - bottom));
    mx = Math.max(4, Math.floor((ox - MAP_W) / 2));
    my = top + 2; // map in the top-left gutter, the mythic bar goes under it
  } else {
    oy = Math.max(top - 10, vh - 187 - bottom);
    mx = Math.floor((vw - MAP_W) / 2);
    my = Math.max(top + 2, oy - MAP_H - 6);
  }
  return { s, u, vw, vh, ox, oy, wide, mx, my, top, bottom };
}
