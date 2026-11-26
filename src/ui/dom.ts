export function $<T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T { return root.querySelector(sel) as T; }
export function el(html: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}
export function esc(s: string): string { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
export function on(root: ParentNode, sel: string, fn: (e: HTMLElement, i: number) => void): void {
  root.querySelectorAll<HTMLElement>(sel).forEach((e, i) => e.addEventListener('click', () => fn(e, i)));
}
export function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = b[i]; b[i] = b[j]; b[j] = t; }
  return b;
}

let modalRoot: HTMLElement | null = null;
let current: HTMLElement | null = null;
export function initModal(root: HTMLElement): void { modalRoot = root; }
export function modalOpen(): boolean { return current !== null; }
export function closeModal(): void { if (current) { current.remove(); current = null; } }
export function openModal(html: string, cls = ''): HTMLElement {
  closeModal();
  const wrap = el(`<div class='veil ${cls}'><div class='sheet'>${html}</div></div>`);
  (modalRoot || document.body).appendChild(wrap);
  current = wrap;
  return wrap;
}
