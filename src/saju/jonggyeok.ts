import type { Element, Note, Pillars, YongsinSet } from '../types.js';
import { ELEMENTS } from '../types.js';
import { BRANCH_EL, elementOf, generatedBy, generates, groupOf } from './elements.js';
import { detectHapChung } from './hapchung.js';
import { hasRoot } from './naegyeok.js';
import type { Quant } from './quantify.js';
import { toRoles } from './yongsin.js';

const SRC = '이재승 2018 「현대 사회의 종격사주에 대한 고찰」 p.833–836';

/** 종격 의심 신호 (설계 7.4). a: 완성 국 오행 ≠ 일간 오행 / b: 네 지지 본기가 모두 식재관 + 비겁·인성 오행 뿌리 없음 / c: support ≤25 또는 ≥100 */
export function jonggyeokSignals(p: Pillars, q: Quant): { signals: ('a' | 'b' | 'c')[]; mainElement: Element | '식재관'; refSet?: YongsinSet; notes: Note[] } {
  const d = q.dayEl;
  const h = detectHapChung(p);
  const guk = [...h.samhap, ...h.banghap][0];
  const branchEls = [p.year.branch, p.month.branch, p.day.branch, p.hour.branch].map(b => BRANCH_EL[b]);
  const allOutflow = branchEls.every(e => ['식상', '재성', '관성'].includes(groupOf(d, e)));
  const signals: ('a' | 'b' | 'c')[] = [];
  if (guk && guk.el !== d) signals.push('a');
  if (allOutflow && !hasRoot(p, d) && !hasRoot(p, elementOf(d, '인성'))) signals.push('b');
  if (q.support <= 25 || q.support >= 100) signals.push('c');
  const excl = (e: Element) => q.byElement[e] - (e === d ? 20 : 0);
  const main: Element | '식재관' = allOutflow ? '식재관' : guk ? guk.el : ELEMENTS.reduce((a, b) => (excl(b) > excl(a) ? b : a));
  if (!signals.length) return { signals, mainElement: main, notes: [] };
  const roles = main === '식재관'
    ? toRoles([elementOf(d, '식상'), elementOf(d, '재성'), elementOf(d, '관성')], [], [])
    : toRoles([main], [generatedBy(main), generates(main)], []);
  const refSet: YongsinSet = {
    id: 'jonggyeok', label: `종격 가정 참고 용신(${main})`, roles,
    basis: [{ code: 'JONGGYEOK_REF', message: '종격이라면: 주된 오행 + 그것을 생하는 오행 + 그것이 생하는 오행 (종세격은 식상·재성·관성)', source: SRC, interpretive: true }],
  };
  const notes: Note[] = [{ code: 'JONGGYEOK_SUSPECT', message: `종격 가능(신호 ${signals.join(',')}): 용신 판정 보류, 전문가 확인 권장`, source: SRC, interpretive: true }];
  return { signals, mainElement: main, refSet, notes };
}
