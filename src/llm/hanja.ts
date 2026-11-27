/** 작명가 LLM 판단 ③: 음절별 한자 고르기의 출력 계약 */
export interface HanjaPick { syllable: string; hanja: string[]; reason: string }
export interface HanjaPicksOutput { picks: HanjaPick[] }

/** LLM 출력 검증: 로직이 제시한 음절마다, 제시한 한자 안에서 1~2자, 이유 필수 */
export function validateHanjaPicks(out: any, offered: Record<string, string[]>): string[] {
  if (!out || !Array.isArray(out.picks)) return ['picks 배열 없음'];
  const p: string[] = [];
  const seen = new Set<string>();
  for (const x of out.picks) {
    const s = x?.syllable;
    if (!(s in offered)) { p.push(`입력에 없는 음절: ${s}`); continue; }
    if (seen.has(s)) p.push(`음절 중복: ${s}`);
    seen.add(s);
    const hs: unknown[] = Array.isArray(x.hanja) ? x.hanja : [];
    if (hs.length < 1 || hs.length > 2) p.push(`고른 수 오류: ${s} ${hs.length}자`);
    const dup = new Set<unknown>();
    for (const h of hs) {
      if (!offered[s].includes(h as string)) p.push(`목록 밖 한자: ${s} ${h}`);
      if (dup.has(h)) p.push(`중복 한자: ${s} ${h}`);
      dup.add(h);
    }
    if (typeof x.reason !== 'string' || !x.reason.trim()) p.push(`이유 없음: ${s}`);
  }
  for (const s of Object.keys(offered)) if (!seen.has(s)) p.push(`빠진 음절: ${s}`);
  return p;
}

/** 검증된 출력 → picks 파일 형식 {음절: [한자…]} */
export const toPicks = (out: HanjaPicksOutput): Record<string, string[]> =>
  Object.fromEntries(out.picks.map(x => [x.syllable, [...new Set(x.hanja)]]));
