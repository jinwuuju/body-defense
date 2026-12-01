// Chest opening shared by the result screen and the home screen: the chest shakes, bursts in the rarity colour, the skin appears.
import { UNIT } from '../data/defs';
import { ACCS, RARITY, RARITY_COLOR, STAT_NAME } from '../data/meta';
import { skinValue, type ChestResult } from '../core/meta';
import { buzz, sfx } from '../view/audio';
import { uiIcon, unitIcon } from '../view/sprites';

export function pct(v: number): string { return Math.round(v * 100) + '%'; }

export function revealChest(host: HTMLElement, res: ChestResult, done: () => void): void {
  const s = res.skin, after = res.isNew ? 'NEW! 새 스킨' : res.money ? '최대 레벨이라 원고료 +' + res.money : 'Lv.' + res.lv + '로 강화';
  host.innerHTML = `<div class='rv r${s.r}' style='--rc:${RARITY_COLOR[s.r]}'>
    <div class='rv-a'><img class='rv-chest' src='${uiIcon('chest')}' alt=''><small>상자를 여는 중…</small></div>
    <div class='rv-b'><div class='rv-rays'></div><img class='rv-unit' src='${unitIcon(s.unit, s.acc)}' alt=''>
      <span class='rv-rar'>${RARITY[s.r]}</span><b>${ACCS[s.acc].name}</b>
      <small>${UNIT[s.unit].name} 전용 · ${STAT_NAME[s.stat]} +${pct(skinValue(s, res.lv))}</small>
      <em>${after}</em><button class='rv-ok primary'>확인</button></div></div>`;
  const rv = host.querySelector('.rv')!;
  sfx('gRoll', s.r + 1);
  window.setTimeout(() => { rv.classList.add('open'); sfx('gWin', s.r + 1); if (s.r >= 2) buzz(40 + s.r * 20); }, 950);
  host.querySelector('.rv-ok')!.addEventListener('click', () => { host.innerHTML = ''; done(); });
}
