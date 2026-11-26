import type { Branch, Element, Note, Pillars } from '../types.js';
import type { PosKey, Quant } from './quantify.js';
import { generates } from './elements.js';

export interface JohuResult { target: 'hanseup' | 'nanjo' | null; satisfied: boolean | null; yongsin: Element[]; goodBranches: Branch[]; notes: Note[] }

const WINTER: Branch[] = ['亥', '子', '丑'];
const SUMMER: Branch[] = ['巳', '午', '未'];
const PILLAR_OF: Record<PosKey, number> = { ys: 0, yb: 0, ms: 1, mb: 1, ds: 2, db: 2, hs: 3, hb: 3 };
const SRC = '이재승 2019 p.124–127';

/** 조후 판정 (이재승 2019 p.124–127, lee2019_yongsin_rules.md 5절) */
export function judgeJohu(p: Pillars, q: Quant): JohuResult {
  const mb = p.month.branch;
  const target = WINTER.includes(mb) ? 'hanseup' : SUMMER.includes(mb) ? 'nanjo' : null;
  if (!target) return { target: null, satisfied: null, yongsin: [], goodBranches: [], notes: [] };
  const [A, B]: Element[] = target === 'hanseup' ? ['火', '木'] : ['水', '金'];
  const season = target === 'hanseup' ? WINTER : SUMMER;
  const yongsin = [A, B];
  const goodBranches: Branch[] = target === 'hanseup' ? ['未', '戌'] : ['丑', '辰'];
  const excl = (e: Element) => q.byElement[e] - (e === q.dayEl ? 20 : 0);
  const notes: Note[] = [];
  const name = target === 'hanseup' ? '한습' : '난조';

  let satisfied = false;
  let why = '';
  const dayStem = p.day.stem;
  if (q.support >= 76 && ((target === 'hanseup' && (dayStem === '丙' || dayStem === '丁')) || (target === 'nanjo' && (dayStem === '壬' || dayStem === '癸')))) {
    satisfied = true; why = `${dayStem} 일간이 신강하여 조후가 저절로 해결됨 (각주 34)`;
  } else {
    const doubled = season.includes(p.hour.branch);
    const threshold = doubled ? 45 : 30;
    const eff = doubled ? 0.9 * 45 : 30;
    const aPositions = q.positions.filter(x => x.pos !== 'ds' && x.el === A);
    const bPositions = q.positions.filter(x => x.pos !== 'ds' && x.el === B);
    const near = bPositions.some(b => aPositions.some(a => Math.abs(PILLAR_OF[a.pos] - PILLAR_OF[b.pos]) <= 1)) && generates(B) === A;
    const others = (['木', '火', '土', '金', '水'] as Element[]).map(e => excl(e));
    if (excl(A) >= eff) { satisfied = true; why = `${A} ${excl(A)} ≥ 기준 ${threshold}`; }
    else if (doubled && aPositions.length >= 3 && aPositions.some(a => a.pos === 'db')) { satisfied = true; why = `일지 포함 ${A} 3개 이상`; }
    else if (excl(A) > excl(B) && excl(A) + excl(B) >= eff && near) { satisfied = true; why = `${A}>${B}, ${B}+${A} ${excl(A) + excl(B)} ≥ ${threshold}, 근거리 ${B}生${A}`; }
    else if (excl(A) < excl(B) && excl(B) === Math.max(...others)) { satisfied = true; why = `${B}가 사주에서 가장 강함`; }
    else why = `${A} ${excl(A)}, ${B} ${excl(B)} (기준 ${threshold})로 ${name}을 해소하지 못함`;
    if (doubled) notes.push({ code: 'JOHU_DOUBLED', message: `월지·시지 모두 ${name}: 기준 45, 근접 = 90% 이상`, source: SRC, interpretive: true });
    notes.push({ code: 'JOHU_NEAR_RULE', message: '근거리 = 같은 기둥 또는 이웃한 기둥', source: SRC, interpretive: true });
  }
  notes.unshift({ code: satisfied ? 'JOHU_SATISFIED' : 'JOHU_UNSATISFIED', message: `${name} 사주 조후 ${satisfied ? '충족' : '미충족'}: ${why}`, source: SRC });
  return { target, satisfied, yongsin, goodBranches, notes };
}
