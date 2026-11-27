import type { Element, Note, Pillars } from '../types.js';
import { BRANCH_EL, HIDDEN, STEM_EL, elementOf } from './elements.js';
import type { Quant } from './quantify.js';

const branches = (p: Pillars) => [p.year.branch, p.month.branch, p.day.branch, p.hour.branch];

/** 지지 지장간 중기·정기에 el 천간이 있으면 뿌리. 土는 중기·정기의 火도 뿌리로 본다 (이재승 2018 종격 논문 각주 17) */
export function hasRoot(p: Pillars, el: Element): boolean {
  return branches(p).some(b => {
    const h = HIDDEN[b];
    const mainTwo = h.length === 3 ? h.slice(1) : h;
    return mainTwo.some(s => STEM_EL[s] === el || (el === '土' && STEM_EL[s] === '火'));
  });
}

/** 내격 확인 (이재승 2019 p.103–104) */
export function checkNaegyeok(p: Pillars, q: Quant): { naegyeok: boolean; note: Note } {
  const d = q.dayEl;
  let ok: boolean;
  if (q.support <= 60) ok = hasRoot(p, d) || hasRoot(p, elementOf(d, '인성'));
  else {
    const outs = [elementOf(d, '식상'), elementOf(d, '재성'), elementOf(d, '관성')];
    ok = outs.some(e => branches(p).some(b => BRANCH_EL[b] === e) || hasRoot(p, e));
  }
  return {
    naegyeok: ok,
    note: ok
      ? { code: 'NAEGYEOK', message: '내격: 일간의 의지처 또는 설기처가 지지에 있음', source: '이재승 2019 p.103–104' }
      : { code: 'NOT_NAEGYEOK', message: '내격 조건 미충족: 외격(종격) 의심', source: '이재승 2019 p.103–104' },
  };
}
