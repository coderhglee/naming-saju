import type { Branch, Element, Group, Stem } from '../types.js';

export const STEMS: Stem[] = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const BRANCHES: Branch[] = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const STEM_EL: Record<Stem, Element> = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
export const BRANCH_EL: Record<Branch, Element> = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
/** 지장간 여기·중기·정기 순. 이재승(2018) 종격 논문 각주 16 */
export const HIDDEN: Record<Branch, Stem[]> = {
  子: ['壬', '癸'], 丑: ['癸', '辛', '己'], 寅: ['戊', '丙', '甲'], 卯: ['甲', '乙'], 辰: ['乙', '癸', '戊'], 巳: ['戊', '庚', '丙'],
  午: ['丙', '己', '丁'], 未: ['丁', '乙', '己'], 申: ['戊', '壬', '庚'], 酉: ['庚', '辛'], 戌: ['辛', '丁', '戊'], 亥: ['戊', '甲', '壬'],
};
const CYCLE: Element[] = ['木', '火', '土', '金', '水'];
export const generates = (a: Element): Element => CYCLE[(CYCLE.indexOf(a) + 1) % 5];
export const controls = (a: Element): Element => CYCLE[(CYCLE.indexOf(a) + 2) % 5];
export const generatedBy = (a: Element): Element => CYCLE[(CYCLE.indexOf(a) + 4) % 5];
export const controlledBy = (a: Element): Element => CYCLE[(CYCLE.indexOf(a) + 3) % 5];
export function groupOf(dayEl: Element, el: Element): Group {
  if (el === dayEl) return '비겁';
  if (generates(el) === dayEl) return '인성';
  if (generates(dayEl) === el) return '식상';
  if (controls(dayEl) === el) return '재성';
  return '관성';
}
export function elementOf(dayEl: Element, g: Group): Element {
  return { 비겁: dayEl, 인성: generatedBy(dayEl), 식상: generates(dayEl), 재성: controls(dayEl), 관성: controlledBy(dayEl) }[g];
}
export const isYang = (s: Stem): boolean => STEMS.indexOf(s) % 2 === 0;
/** 두 오행의 관계 */
export function relation(a: Element, b: Element): 'same' | 'gen' | 'ctl' {
  if (a === b) return 'same';
  if (generates(a) === b || generates(b) === a) return 'gen';
  return 'ctl';
}
