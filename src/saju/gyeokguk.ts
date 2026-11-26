import type { Group, Note, Pillars, Stem } from '../types.js';
import { HIDDEN, STEM_EL, groupOf, isYang } from './elements.js';
import type { Quant } from './quantify.js';

export type Gyeok = '정재격' | '편재격' | '정관격' | '칠살격' | '정인격' | '편인격' | '식신격' | '상관격' | '건록격' | '양인격' | '비견격' | '겁재격';
export type TenGod = '비견' | '겁재' | '식신' | '상관' | '편재' | '정재' | '편관' | '정관' | '편인' | '정인';
const SRC = '이재승 2019 p.112–114';

export function tenGod(day: Stem, s: Stem): TenGod {
  const same = isYang(day) === isYang(s);
  const g = groupOf(STEM_EL[day], STEM_EL[s]);
  return ({ 비겁: same ? '비견' : '겁재', 식상: same ? '식신' : '상관', 재성: same ? '편재' : '정재', 관성: same ? '편관' : '정관', 인성: same ? '편인' : '정인' } as const)[g];
}

/** 격 판정: 월지 지장간 중 월간·연간·시간 투출 → 여러 개면 정기 → 투출 없으면 정기 */
export function judgeGyeok(p: Pillars): { gyeok: Gyeok; stem: Stem; via: '투출' | '정기'; notes: Note[] } {
  const h = HIDDEN[p.month.branch];
  const jeonggi = h[h.length - 1];
  const visible = [p.month.stem, p.year.stem, p.hour.stem];
  const out = h.filter(s => visible.includes(s));
  const notes: Note[] = [];
  let stem: Stem; let via: '투출' | '정기';
  if (out.length === 1) { stem = out[0]; via = '투출'; }
  else if (out.length > 1) {
    stem = jeonggi; via = out.includes(jeonggi) ? '투출' : '정기';
    if (!out.includes(jeonggi)) notes.push({ code: 'GYEOK_SARYEONG_UNRESOLVED', message: `여기·중기(${out.join('·')})가 함께 투출: 사령 판정 기준이 없어 정기 ${jeonggi}로 잡음`, source: SRC, interpretive: true });
  } else { stem = jeonggi; via = '정기'; }
  const day = p.day.stem;
  const tg = tenGod(day, stem);
  const map: Record<TenGod, Gyeok> = { 정재: '정재격', 편재: '편재격', 정관: '정관격', 편관: '칠살격', 정인: '정인격', 편인: '편인격', 식신: '식신격', 상관: '상관격', 비견: '비견격', 겁재: '겁재격' };
  let gyeok = map[tg];
  if ((tg === '비견' || tg === '겁재') && day !== '戊' && day !== '己') gyeok = tg === '비견' ? '건록격' : '양인격';
  notes.unshift({ code: 'GYEOK', message: `${gyeok} (월지 ${p.month.branch}의 ${stem}, ${via})`, source: SRC });
  return { gyeok, stem, via, notes };
}

/** 격국용신 (이재승 2019 p.113–114). 합살·합상은 v1 제외 */
export function gyeokYongsin(g: Gyeok, p: Pillars, q: Quant): { yong: Group[]; notes: Note[] } {
  const strong = q.support >= 61;
  const notes: Note[] = [];
  const sanggwanOut = [p.year.stem, p.month.stem, p.hour.stem].some(s => tenGod(p.day.stem, s) === '상관');
  let yong: Group[];
  switch (g) {
    case '정재격': case '편재격': yong = ['식상', '관성']; break;
    case '정관격': yong = strong && !sanggwanOut ? ['재성'] : ['인성']; break;
    case '정인격': yong = ['관성', '비겁']; break;
    case '식신격': yong = ['재성', '관성']; break;
    case '칠살격': yong = strong ? ['식상'] : ['인성']; notes.push({ code: 'HAPSAL_OMITTED', message: '칠살격의 합살(양간 겁재·음간 상관)은 적용하지 않음', source: SRC }); break;
    case '상관격': yong = ['인성', '재성']; notes.push({ code: 'HAPSANG_OMITTED', message: '상관격의 합(양간 편인·음간 편관)은 적용하지 않음', source: SRC }); break;
    case '편인격': yong = ['재성']; break;
    default: yong = ['관성', '식상'];
  }
  return { yong, notes };
}
