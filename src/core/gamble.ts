// Risk-literacy gamble: two offers framed the way press releases frame numbers. The player should read the fine print.
export interface Offer { head: string; fine: string; p: number; }
export interface OfferPair { a: Offer; b: Offer; lesson: string; }

const ri = (r: () => number, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1));

export function makeOffers(r: () => number): OfferPair {
  const k = Math.floor(r() * 6);
  let lo: Offer, hi: Offer, lesson: string;
  if (k === 0) {
    const b = ri(r, 2, 4), m = ri(r, 3, 4), b2 = ri(r, 12, 18), add = ri(r, 8, 14);
    lo = { head: `성공 확률 ${m}배!`, fine: `${b}% → ${b * m}%`, p: (b * m) / 100 };
    hi = { head: `성공 확률 ${add}%p 상승`, fine: `${b2}% → ${b2 + add}%`, p: (b2 + add) / 100 };
    lesson = '「몇 배」는 기준값이 작으면 별것 아니다. 최종 확률을 본다.';
  } else if (k === 1) {
    const n = ri(r, 8, 12), m = ri(r, 18, 30) * 10;
    lo = { head: `${n}명 중 1명 성공`, fine: `백분율로 약 ${Math.round(100 / n)}%`, p: 1 / n };
    hi = { head: `1,000명 중 ${m}명 성공`, fine: `백분율로 ${m / 10}%`, p: m / 1000 };
    lesson = '분모가 다르면 같은 분모로 바꿔서 비교한다.';
  } else if (k === 2) {
    const f = ri(r, 68, 78), s = ri(r, 10, 18);
    hi = { head: `실패율 ${f}%`, fine: `성공률로 바꾸면 ${100 - f}%`, p: (100 - f) / 100 };
    lo = { head: `성공률 ${s}%`, fine: `실패율로 바꾸면 ${100 - s}%`, p: s / 100 };
    lesson = '실패율 80%와 성공률 20%는 같은 말이다. 틀을 뒤집어 본다.';
  } else if (k === 3) {
    const x = ri(r, 12, 20), per = ri(r, 8, 12), t = ri(r, 10, 14);
    lo = { head: `지난 판 성공 ${x}건!`, fine: `시도 ${x * per}건 가운데`, p: 1 / per };
    hi = { head: '지난 판 성공 3건', fine: `시도 ${t}건 가운데`, p: 3 / t };
    lesson = '성공 건수만으로는 알 수 없다. 분모(시도 횟수)를 확인한다.';
  } else if (k === 4) {
    const b = ri(r, 3, 4) * 2, b2 = ri(r, 14, 18), add = ri(r, 8, 12);
    lo = { head: '효과 50% 향상', fine: `${b}% → ${b * 1.5}%`, p: (b * 1.5) / 100 };
    hi = { head: `효과 ${add}%p 향상`, fine: `${b2}% → ${b2 + add}%`, p: (b2 + add) / 100 };
    lesson = '%와 %p(퍼센트포인트)는 다르다. 50% 향상은 6%가 9%가 되는 것일 수 있다.';
  } else {
    const mx = ri(r, 40, 50), avg = ri(r, 9, 13), a2 = ri(r, 20, 28);
    lo = { head: `최대 ${mx}% 성공`, fine: `조건에 따라 3~${mx}%, 평균 ${avg}%`, p: avg / 100 };
    hi = { head: `평균 ${a2}% 성공`, fine: `대부분 ${a2 - 3}~${a2 + 3}%`, p: a2 / 100 };
    lesson = '「최대」는 가장 좋은 경우다. 평균이나 범위를 묻는다.';
  }
  return r() < 0.5 ? { a: lo, b: hi, lesson } : { a: hi, b: lo, lesson };
}
