import type { Element, Note, Stem, Branch } from '../types.js';
import { loadRadicals, loadUnihan } from '../data/load.js';
import { BRANCH_EL, STEM_EL } from '../saju/elements.js';

export interface Jawon { char: string; el: Element | null; weight: number; via: 'ganji' | 'radical' | 'conditional' | 'unknown'; radical?: number; notes: Note[] }
const SRC = '이재승 2024 「인명 한자 214 부수의 자원에 의한 성명학적 오행 배속」';

export function strengthWeight(strength: string, status: string): number {
  if (status === 'unclear' || status === 'missing_in_paper') return 0;
  if (status === 'weak_or_unclear') return 0.2;
  if (strength.startsWith('強')) return 1.0;
  if (strength.startsWith('弱')) return 0.4;
  return 0.7;
}

export function jawonOf(ch: string): Jawon {
  if (ch in STEM_EL) return { char: ch, el: STEM_EL[ch as Stem], weight: 1, via: 'ganji', notes: [] };
  if (ch in BRANCH_EL) return { char: ch, el: BRANCH_EL[ch as Branch], weight: 1, via: 'ganji', notes: [] };
  const u = loadUnihan().get(ch);
  if (!u) return { char: ch, el: null, weight: 0, via: 'unknown', notes: [{ code: 'JAWON_UNKNOWN', message: `${ch}: 부수 정보 없음`, source: 'Unihan' }] };
  const notes: Note[] = [];
  let el: Element | null; let weight: number; let via: Jawon['via'] = 'radical';
  if (u.radical === 39) { el = '火'; weight = 0.4; via = 'conditional'; notes.push({ code: 'JAWON_CONDITIONAL', message: `${ch}: 子부 → '아이·자손' 뜻으로 火 약`, source: `${SRC} 3획 ⑩` }); }
  else if (u.radical === 161) { el = '金'; weight = 0.7; via = 'conditional'; notes.push({ code: 'JAWON_CONDITIONAL', message: `${ch}: 辰부 → '조개칼' 뜻으로 金`, source: `${SRC} 7획 ⑮` }); }
  else {
    const r = loadRadicals().get(u.radical);
    el = r?.ohaeng[0] ?? null;
    weight = r ? strengthWeight(r.strength, r.status) : 0;
    if (r && r.ohaeng.length > 1) weight = 0.2;
    if (!el || weight === 0) { el = null; weight = 0; via = 'unknown'; }
  }
  if (weight < 0.4) notes.push({ code: 'JAWON_WEAK', message: `${ch}: 부수(${u.radical}) 자원오행이 ${weight === 0 ? '불명' : '미약'}해 용신 보완 효과가 약하거나 없음`, source: SRC, interpretive: true });
  return { char: ch, el, weight, via, radical: u.radical, notes };
}
