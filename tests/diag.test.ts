import { it } from 'vitest';
import { runBot } from './bot';

it('diag', () => {
  for (const smart of [true, false]) {
    const rs = Array.from({ length: 24 }, (_, i) => runBot(1000 + i * 7, smart));
    const line: string[] = [];
    for (let w = 1; w <= 20; w++) { const xs = rs.filter(r => r.wave >= w).map(r => r.peaks[w]); line.push(w + ':' + (xs.length ? Math.round((100 * xs.reduce((a, b) => a + b, 0)) / xs.length) : '-')); }
    console.log((smart ? 'SMART' : 'DUMB ') + ' peak% ' + line.join(' '));
    console.log('  bossT ' + rs.map(r => r.bossT.join('/')).join(' | '));
    console.log('  why ' + rs.map(r => (r.win ? 'W' : r.wave + r.why)).join(' '));
  }
}, 120000);
