import type { InmyeongEntry, Note } from '../types.js';
import { decompose, syllables } from './hangul.js';
import { pronounce } from './pronounce.js';
import { meaningWarnings } from './meaning.js';

export interface AvoidName { hangul: string; hanja?: string; relation: 'elder' | 'peer' }
export interface CandidateInput { hangul: string; hanja: string; mine?: boolean; source?: string; hanjaNote?: { meaning: string; reason: string; wishFit?: number } }
export interface Dolim { pos: 'middle' | 'last'; hangul: string; hanja: string }
export interface CheckResult { eliminated: boolean; reasons: Note[]; warnings: Note[] }
/** 돌림자 자리(가운데=이름 첫 글자, 끝=이름 끝 글자)에 그 한글이 있는가 */
export function dolimFits(given: string, d: Dolim): boolean {
  const syl = [...given];
  return syl[d.pos === 'middle' ? 0 : syl.length - 1] === d.hangul;
}
export const BAD_CHARS = ['死', '病', '亡', '凶', '殺', '苦', '哭', '惡', '鬼', '喪'];

/** 두음법칙: 지정 음의 첫소리 ㄹ→ㄴ/ㅇ, ㄴ→ㅇ 허용 (인명용 한자표 주 1) */
function readingOk(syl: string, readings: string[]): boolean {
  if (readings.includes(syl)) return true;
  const t = decompose(syl);
  return readings.some(r => {
    const d = decompose(r);
    if (d.jung !== t.jung || d.jong !== t.jong) return false;
    return (d.cho === 'ㄹ' && (t.cho === 'ㄴ' || t.cho === 'ㅇ')) || (d.cho === 'ㄴ' && t.cho === 'ㅇ');
  });
}
const jamoSeq = (s: string) => syllables(s).flatMap(x => { const d = decompose(x); return [d.cho, d.jung, d.jong].filter(Boolean); });
function editDistance(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function checkCandidate(c: CandidateInput, ctx: { surname: { hangul: string; hanja: string }; dolim?: Dolim; avoid: AvoidName[]; inmyeong: Map<string, InmyeongEntry> }): CheckResult {
  const reasons: Note[] = [], warnings: Note[] = [];
  const syl = syllables(c.hangul), han = [...c.hanja];
  if (!syl.length || syl.length !== [...c.hangul].length || !han.length) {
    reasons.push({ code: 'INVALID_NAME', message: `이름은 한글 음절과 한자로만 입력해야 함: '${c.hangul}' / '${c.hanja}'` });
    return { eliminated: true, reasons, warnings };
  }
  if (syl.length !== han.length) reasons.push({ code: 'LENGTH_MISMATCH', message: `한글 ${syl.length}자와 한자 ${han.length}자가 다름` });
  han.forEach((h, i) => {
    const e = ctx.inmyeong.get(h);
    if (!e) { reasons.push({ code: 'NOT_INMYEONG', message: `${h}: 인명용 한자 목록(표준 유니코드 9,099자)에 없음. 법원 DB가 내부 코드로 저장한 글자(약 396자)일 수 있으니 대법원 인명용 한자 조회로 확인 필요`, source: '대법원 인명용 한자 조회 API 재조회(2026-11-26), 인명용 한자표(2024. 6. 11. 시행)' }); return; }
    if (e.status === 'court_db_nonstandard_code') warnings.push({ code: 'COURT_NONSTANDARD', message: `${h}: 법원 DB가 내부 코드로 저장한 글자. 출생신고 전 전산 입력 가능 여부 확인 필요`, source: '대법원 인명용 한자 조회 API 재조회' });
    warnings.push(...meaningWarnings(h));
    if (syl[i] && !readingOk(syl[i], e.readings)) reasons.push({ code: 'READING_MISMATCH', message: `${h}의 지정 음(${e.readings.join(',')})과 '${syl[i]}'가 다름`, source: '인명용 한자표 주 1' });
  });
  if (syllables(ctx.surname.hangul).length + syl.length > 5) reasons.push({ code: 'TOO_LONG', message: '성 포함 5자 초과', source: '가족관계등록규칙 제37조' });
  const dolimIdx = ctx.dolim ? (ctx.dolim.pos === 'middle' ? 0 : syl.length - 1) : -1;
  if (ctx.dolim && (syl[dolimIdx] !== ctx.dolim.hangul || han[dolimIdx] !== ctx.dolim.hanja)) reasons.push({ code: 'DOLIM_MISMATCH', message: `돌림자(${ctx.dolim.hangul}/${ctx.dolim.hanja}) 위치 불일치` });
  for (const ch of han) if (BAD_CHARS.includes(ch)) warnings.push({ code: 'BAD_CHAR', message: `${ch}: 흉한 뜻의 글자`, source: '흉자 고정 목록', interpretive: true });

  const mine = (i: number) => i !== dolimIdx;
  for (const a of ctx.avoid) {
    // 피할 이름: 3자 이상이면 첫 글자를 성으로 보고 뺀다, 2자 이하는 이름만 적은 것으로 본다 (해석값)
    const allSyl = syllables(a.hangul);
    const aSyl = allSyl.length >= 3 ? allSyl.slice(1) : allSyl;
    const aGiven = aSyl.join('');
    const allHan = a.hanja ? [...a.hanja] : [];
    const aHan = allHan.length >= 3 ? allHan.slice(1) : allHan;
    if (a.relation === 'peer') {
      if (aGiven === syl.join('')) { reasons.push({ code: 'PEER_SAME', message: `주변 이름 '${a.hangul}'과 이름이 같음` }); continue; }
      const d1 = editDistance(jamoSeq(syl.join('')), jamoSeq(aGiven));
      const d2 = editDistance(jamoSeq(pronounce(ctx.surname.hangul + syl.join(''))), jamoSeq(pronounce(ctx.surname.hangul + aGiven)));
      if (d1 <= 1 || d2 <= 1) warnings.push({ code: 'PEER_SIMILAR', message: `주변 이름 '${a.hangul}'과 발음이 비슷함 (실제 발음 ${pronounce(ctx.surname.hangul + syl.join(''))} / ${pronounce(ctx.surname.hangul + aGiven)})` });
    } else {
      const overlap = [...syl.filter((s, i) => mine(i) && aSyl.includes(s)), ...han.filter((h, i) => mine(i) && aHan.includes(h))];
      if (overlap.length) warnings.push({ code: 'ELDER_OVERLAP', message: `웃어른 '${a.hangul}'과 글자 겹침(${[...new Set(overlap)].join(',')}): 피휘 관습`, source: '장유승 2021 p.16·34' });
    }
  }
  return { eliminated: reasons.length > 0, reasons, warnings };
}
