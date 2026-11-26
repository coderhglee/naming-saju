import type { Element, Note, Pillars, Role, YongsinSet } from '../types.js';
import { ELEMENTS } from '../types.js';
import { controlledBy, controls, elementOf, generatedBy, generates } from './elements.js';
import { quantify, type Quant } from './quantify.js';
import { judgeJohu, type JohuResult } from './johu.js';
import { checkNaegyeok } from './naegyeok.js';
import { judgeGyeok, gyeokYongsin } from './gyeokguk.js';
import { sensitivity } from './hapchung.js';
import { jonggyeokSignals } from './jonggyeok.js';

const SRC = '이재승 2019 p.120–124';

/** 역할 배정 (설계 7.2, 해석값): 용·희·길 → 기신 = 첫 용신을 극하는 오행 → 구신 = 기신을 생하는 오행 → 나머지 한신 */
export function toRoles(yong: Element[], hui: Element[], gil: Element[]): Record<Element, Role> {
  const r: Partial<Record<Element, Role>> = {};
  for (const e of yong) r[e] ??= '용신';
  for (const e of hui) r[e] ??= '희신';
  for (const e of gil) r[e] ??= '길신';
  const gi = controlledBy(yong[0]);
  r[gi] ??= '기신';
  if (r[gi] === '기신') r[generatedBy(gi)] ??= '구신';
  for (const e of ELEMENTS) r[e] ??= '한신';
  return r as Record<Element, Role>;
}

function eokbu(q: Quant): { yong: Element[]; hui: Element[]; gil: Element[]; notes: Note[] } {
  const d = q.dayEl, g = q.byGroup, E = (x: Parameters<typeof elementOf>[1]) => elementOf(d, x);
  const notes: Note[] = [];
  if (q.support <= 60) {
    const top = (['식상', '재성', '관성'] as const).reduce((a, b) => (g[b] > g[a] ? b : a));
    notes.push({ code: 'EOKBU_WEAK', message: `${q.stage}(${q.support}): ${top}이 강해서 약함`, source: SRC, interpretive: true });
    if (top === '재성') return { yong: [E('비겁')], hui: [E('인성')], gil: [], notes };
    if (top === '관성') notes.push({ code: 'SIKSANG_JESAL', message: '관성 과다: 식상제살(식상 용신) 가능성은 참고만 함', source: SRC });
    return { yong: [E('인성')], hui: [E('비겁')], gil: [], notes };
  }
  const bigeop = g.비겁 - 20;
  if (bigeop >= g.인성) {
    notes.push({ code: 'EOKBU_STRONG', message: `${q.stage}(${q.support}): 비겁이 강해서 강함`, source: SRC, interpretive: true });
    return { yong: [E('관성')], hui: [E('재성')], gil: [E('식상')], notes };
  }
  notes.push({ code: 'EOKBU_STRONG', message: `${q.stage}(${q.support}): 인성이 강해서 강함`, source: SRC, interpretive: true });
  return { yong: [E('재성')], hui: [E('식상')], gil: [], notes };
}

function tonggwan(q: Quant): Element | null {
  for (const a of ELEMENTS) {
    const b = controls(a);
    const [x, y] = [q.byElement[a], q.byElement[b]];
    if (x >= 40 && y >= 40 && Math.abs(x - y) <= 10) return generates(a);
  }
  return null;
}

export interface YongsinResult { quant: Quant; johu: JohuResult; naegyeok: boolean; sets: YongsinSet[]; notes: Note[] }

export function deriveYongsin(p: Pillars, opts: { quant?: Quant; base?: boolean } = {}): YongsinResult {
  const q = opts.quant ?? quantify(p);
  const johu = judgeJohu(p, q);
  const ng = checkNaegyeok(p, q);
  const notes: Note[] = [ng.note, ...johu.notes];
  const sets: YongsinSet[] = [];
  const eb = eokbu(q);
  if (johu.target && johu.satisfied === false) {
    const [A, B] = johu.yongsin;
    sets.push({ id: 'johu', label: '조후용신', roles: toRoles([A], [B], []), basis: [...johu.notes.slice(0, 1), { code: 'JOHU_FIRST', message: '조후 미충족: 신강·신약·격국과 관계없이 조후 우선', source: '이재승 2019 p.124' }] });
    if (eb.yong.includes(A) || eb.yong.includes(B)) notes.push({ code: 'JOHU_EOKBU_AGREE', message: '조후용신과 억부용신이 일치: 더 좋은 용신', source: '이재승 2019 p.125' });
  } else {
    sets.push({ id: 'eokbu', label: '억부용신', roles: toRoles(eb.yong, eb.hui, eb.gil), basis: eb.notes });
    if (q.stage === '중화신약' || q.stage === '중화신강') {
      const gy = judgeGyeok(p);
      const gyy = gyeokYongsin(gy.gyeok, p, q);
      const els = gyy.yong.map(g => elementOf(q.dayEl, g));
      sets.push({ id: 'gyeok', label: `격국용신(${gy.gyeok})`, roles: toRoles(els, [], []), basis: [...gy.notes, ...gyy.notes, { code: 'JUNGHWA_BOTH', message: '중화 구간: 억부·격국 용신을 함께 보고 이름에서 상생이 잘 되는 쪽을 택함', source: '이재승 2019 p.120' }] });
    }
  }
  const tg = tonggwan(q);
  if (tg) {
    for (const s of sets) if (s.roles[tg] !== '용신' && s.roles[tg] !== '희신') s.roles[tg] = '길신';
    notes.push({ code: 'TONGGWAN', message: `통관: 상극하는 두 오행이 비등하게 강함 → ${tg}`, source: '이재승 2019 p.128 (기준: 각 40 이상, 차이 10 이하)', interpretive: true });
  }
  if (!opts.base) {
    const sv = sensitivity(p);
    if (sv.changed && sv.altQuant) {
      const alt = deriveYongsin(p, { quant: sv.altQuant, base: true });
      for (const s of alt.sets) sets.push({ ...s, id: `hapchung-${s.id}`, label: `합충 반영 시 ${s.label}` });
      notes.push({ code: 'HAPCHUNG_SENSITIVE', message: `삼합·방합(${sv.guk})을 반영하면 강약 단계가 ${q.stage} → ${sv.altQuant.stage}로 바뀜: 용신이 달라질 수 있음`, source: '설계 7.3 (이재승 2019 p.129 한계)', interpretive: true });
    }
    const jg = jonggyeokSignals(p, q);
    if (jg.refSet) { sets.push(jg.refSet); notes.push(...jg.notes); }
  }
  return { quant: q, johu, naegyeok: ng.naegyeok, sets, notes };
}
