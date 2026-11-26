import type { Element, Group, Pillars } from '../types.js';
import { ELEMENTS } from '../types.js';
import { BRANCH_EL, STEM_EL, groupOf } from './elements.js';

export type Stage = '신약' | '중화신약' | '중화신강' | '신강';
export type PosKey = 'ys' | 'yb' | 'ms' | 'mb' | 'ds' | 'db' | 'hs' | 'hb';
/** 이재승 2019 p.118 표 2 */
export const WEIGHTS: Record<PosKey, number> = { ys: 5, yb: 9, ms: 10, mb: 30, ds: 20, db: 21, hs: 10, hb: 15 };
export const POS_ORDER: PosKey[] = ['ys', 'yb', 'ms', 'mb', 'ds', 'db', 'hs', 'hb'];
export interface Quant {
  byElement: Record<Element, number>; byGroup: Record<Group, number>; support: number; stage: Stage;
  positions: { pos: PosKey; el: Element; weight: number }[]; dayEl: Element;
}

export function positionElements(p: Pillars): Record<PosKey, Element> {
  return {
    ys: STEM_EL[p.year.stem], yb: BRANCH_EL[p.year.branch], ms: STEM_EL[p.month.stem], mb: BRANCH_EL[p.month.branch],
    ds: STEM_EL[p.day.stem], db: BRANCH_EL[p.day.branch], hs: STEM_EL[p.hour.stem], hb: BRANCH_EL[p.hour.branch],
  };
}
export const stageOf = (s: number): Stage => (s <= 45 ? '신약' : s <= 60 ? '중화신약' : s <= 75 ? '중화신강' : '신강');

export function quantify(p: Pillars, override: Partial<Record<PosKey, Element>> = {}): Quant {
  const pe = { ...positionElements(p), ...override };
  const dayEl = pe.ds;
  const byElement = Object.fromEntries(ELEMENTS.map(e => [e, 0])) as Record<Element, number>;
  const byGroup: Record<Group, number> = { 비겁: 0, 인성: 0, 식상: 0, 재성: 0, 관성: 0 };
  const positions = POS_ORDER.map(pos => ({ pos, el: pe[pos], weight: WEIGHTS[pos] }));
  for (const { el, weight } of positions) { byElement[el] += weight; byGroup[groupOf(dayEl, el)] += weight; }
  const support = byGroup.비겁 + byGroup.인성;
  return { byElement, byGroup, support, stage: stageOf(support), positions, dayEl };
}
