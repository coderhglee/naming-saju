import type { CandidateResult, Element, PipelineResult } from '../types.js';
import { ELEMENTS } from '../types.js';
import { BRANCH_EL, STEM_EL } from '../saju/elements.js';
import type { Branch, Stem } from '../types.js';
import { cautionTags, neededElements } from './simple.js';

/** 사주 8글자(본기) 오행 개수와, 이름 한자를 더한 개수 */
export function sajuWithName(c: CandidateResult, r: PipelineResult): { saju: Record<Element, number>; withName: Record<Element, number> } {
  const saju = Object.fromEntries(ELEMENTS.map(e => [e, 0])) as Record<Element, number>;
  for (const p of r.saju.pillars) { saju[STEM_EL[p[0] as Stem]]++; saju[BRANCH_EL[p[1] as Branch]]++; }
  const withName = { ...saju };
  for (const j of c.jawon) if (j.el && j.weight > 0) withName[j.el]++;
  return { saju, withName };
}

export type Grade = '좋음' | '보통' | '아쉬움' | '확인 불가';
/** 항목별 등급 (기준값은 해석값) */
export function axisGrades(c: CandidateResult, r: PipelineResult): { axis: string; grade: Grade; note: string }[] {
  const s = c.scores.find(x => x.setId === c.rank?.followsSet) ?? c.scores[0];
  const n = neededElements(r); const good = n.common.length ? n.common : n.some;
  const KO: Record<Element, string> = { 木: '나무', 火: '불', 土: '흙', 金: '금', 水: '물' };
  const total = ELEMENTS.reduce((a, e) => a + c.eum[e], 0);
  const share = total ? Math.round(good.reduce((a, e) => a + c.eum[e], 0) / total * 100) : 0;
  const g3 = (v: number | undefined, hi: number, mid: number): Grade => (v === undefined ? '확인 불가' : v >= hi ? '좋음' : v >= mid ? '보통' : '아쉬움');
  const a = c.criteriaA;
  const gilCount = a ? Object.values(a.gil).filter(Boolean).length : 0;
  return [
    { axis: '소리', grade: g3(s?.eum, 40, 10), note: `부를 때 소리의 ${share}%가 필요한 기운입니다.` },
    { axis: '한자', grade: g3(s?.ja, 60, 20), note: c.jawon.map(j => `${j.char} ${j.el ? KO[j.el] : '불명'}`).join(', ') + ' 기운입니다.' },
    { axis: '어울림', grade: g3(s?.bae, 50, 0), note: s && s.bae >= 50 ? '성과 이름 한자의 기운이 차례로 이어집니다.' : s && s.bae < 0 ? '성과 이름 한자 사이에 기운이 부딪치는 곳이 있습니다.' : '기운이 크게 돕지도 부딪치지도 않습니다.' },
    { axis: '획수(참고)', grade: a ? (a.allGil ? '좋음' : gilCount >= 2 ? '보통' : '아쉬움') : '확인 불가', note: a ? `81수리 4격 중 ${gilCount}개가 길한 수입니다.` : '획수 정보가 없습니다.' },
  ];
}

const SOUND_TAGS = (t: string) => t.endsWith('비슷') || t === '웃어른과 글자 겹침';
/** 살펴볼 점마다 "한자만 바꾸면 되는지, 소리를 바꿔야 하는지" */
export function fixSuggestions(c: CandidateResult, r: PipelineResult): string[] {
  const out: string[] = [];
  const others = r.candidates.filter(o => o.rank && o.input.hangul === c.input.hangul && o.id !== c.id);
  for (const t of cautionTags(c, r)) {
    if (SOUND_TAGS(t)) { out.push(`${t}: 소리를 바꿔야 해결됩니다.`); continue; }
    const alt = others.filter(o => !cautionTags(o, r).includes(t)).sort((a, b) => a.rank!.position - b.rank!.position)[0];
    out.push(alt
      ? `${t}: 한자만 바꾸면 됩니다. 같은 이름의 ${alt.input.hanja}(${alt.rank!.position}위)는 이 문제가 없습니다.`
      : `${t}: 한자만 바꾸면 됩니다. 넣어 본 조합 중에는 대안이 없어 같은 음의 다른 한자를 넣어 봐야 합니다.`);
  }
  const g = axisGrades(c, r).find(x => x.axis === '소리');
  if (g?.grade === '아쉬움') out.push('소리의 기운이 약한 점은 소리를 바꿔야 나아집니다.');
  return out;
}
