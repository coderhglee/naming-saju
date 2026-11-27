import { compose, decompose, syllables, type Jamo } from './hangul.js';

/** 받침 대표음 (표준발음법 §8–11, 겹받침은 첫 자음 위주로 단순화) */
const REP: Record<string, string> = {
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ', ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ', ㅁ: 'ㅁ', ㄻ: 'ㅁ', ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ', ㅇ: 'ㅇ',
};
const ASP: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' };
const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' };
const NASAL: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };

/** 이름 표준발음 (연음, 비음화, 유음화, 격음화, 경음화). ㄴ첨가 제외 */
export function pronounce(full: string): string {
  const s: Jamo[] = syllables(full).map(decompose);
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1];
    if (!a.jong) continue;
    if (a.jong === 'ㅎ' && ASP[b.cho]) { b.cho = ASP[b.cho]; a.jong = ''; continue; }      // 격음화 ㅎ+ㄱ
    const r0 = REP[a.jong] ?? a.jong;
    if (b.cho === 'ㅎ' && ASP[r0]) { b.cho = ASP[r0]; a.jong = ''; continue; }             // 격음화 ㄱ+ㅎ
    if (b.cho === 'ㅇ') { if (a.jong !== 'ㅇ') { b.cho = a.jong === 'ㅎ' ? 'ㅇ' : a.jong; a.jong = ''; } continue; } // 연음
    let r = r0;
    if (b.cho === 'ㄹ' && r !== 'ㄹ' && r !== 'ㄴ') b.cho = 'ㄴ';                           // ㄹ의 비음화
    if ((b.cho === 'ㄴ' || b.cho === 'ㅁ') && NASAL[r]) r = NASAL[r];                       // 비음화
    if ((r === 'ㄴ' && b.cho === 'ㄹ') || (r === 'ㄹ' && b.cho === 'ㄴ')) { r = 'ㄹ'; b.cho = 'ㄹ'; } // 유음화
    if (TENSE[b.cho] && (r === 'ㄱ' || r === 'ㄷ' || r === 'ㅂ')) b.cho = TENSE[b.cho];     // 경음화
    a.jong = r;
  }
  const last = s[s.length - 1];
  if (last?.jong) last.jong = REP[last.jong] ?? last.jong;
  return s.map(compose).join('');
}
