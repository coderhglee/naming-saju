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

/** 작명가 LLM 판단 ③(쌍): 이름마다 앞뒤 한자 뜻이 이어지는 쌍을 고른다 */
export interface HanjaPair { hanja: string; meaning: string; reason: string; /** 원하는 뜻에 맞는 정도 1~5(신청서에 원하는 뜻이 있을 때) */ wishFit?: number }
export interface HanjaPairsOutput { names: { name: string; pairs: HanjaPair[] }[] }
export const MAX_PAIRS = 5;

export function validateHanjaPairs(out: any, names: string[], offered: Record<string, string[]>, opt: { wish?: boolean } = {}): string[] {
  if (!out || !Array.isArray(out.names)) return ['names 배열 없음'];
  const p: string[] = [];
  const seen = new Set<string>();
  for (const x of out.names) {
    const n = x?.name;
    if (!names.includes(n)) { p.push(`입력에 없는 이름: ${n}`); continue; }
    if (seen.has(n)) p.push(`이름 중복: ${n}`);
    seen.add(n);
    const pairs: any[] = Array.isArray(x.pairs) ? x.pairs : [];
    if (pairs.length < 1 || pairs.length > MAX_PAIRS) p.push(`쌍 수 오류: ${n} ${pairs.length}개`);
    const dup = new Set<string>();
    for (const pr of pairs) {
      const h = String(pr?.hanja ?? ''), hs = [...h], ss = [...n];
      if (hs.length !== ss.length) { p.push(`글자 수 불일치: ${n} ${h}`); continue; }
      hs.forEach((ch, i) => { if (!(offered[ss[i]] ?? []).includes(ch)) p.push(`목록 밖 한자: ${n} ${h} (${ss[i]} ${ch})`); });
      if (dup.has(h)) p.push(`같은 쌍 반복: ${n} ${h}`);
      dup.add(h);
      if (typeof pr.meaning !== 'string' || !pr.meaning.trim() || typeof pr.reason !== 'string' || !pr.reason.trim()) p.push(`뜻·이유 없음: ${n} ${h}`);
      if (opt.wish && !(Number.isInteger(pr.wishFit) && pr.wishFit >= 1 && pr.wishFit <= 5)) p.push(`원하는 뜻 맞음 점수 오류: ${n} ${h}`);
    }
  }
  for (const n of names) if (!seen.has(n)) p.push(`빠진 이름: ${n}`);
  return [...new Set(p)];
}

/** 검증된 쌍 → 채점할 후보 목록 */
export const pairsToCandidates = (out: HanjaPairsOutput) =>
  out.names.flatMap(x => x.pairs.map(pr => ({ hangul: x.name, hanja: pr.hanja, hanjaNote: { meaning: pr.meaning, reason: pr.reason, ...(pr.wishFit !== undefined ? { wishFit: pr.wishFit } : {}) } })));

/** 원하는 뜻에 잘 맞는 짝(맞음 점수 min 이상)이 있는 이름은 그 짝만 남긴다. 없으면 모두 남긴다(사주·수리로 고름). */
export function filterByWish(out: HanjaPairsOutput, min = 4): HanjaPairsOutput {
  return { names: out.names.map(x => {
    const good = x.pairs.filter(p => (p.wishFit ?? 0) >= min);
    return { ...x, pairs: good.length ? good : x.pairs };
  }) };
}

/** 같은 프롬프트로 여러 번 고른 짝을 합친다(합집합). 순서: 나온 횟수 많은 순 → 가장 앞선 순위 → 처음 나온 순. 뜻·이유는 처음 나온 것. */
export function mergePairRuns(runs: HanjaPairsOutput[]): HanjaPairsOutput {
  const by = new Map<string, Map<string, { pair: HanjaPair; count: number; best: number; seen: number; fits: number[] }>>();
  let seen = 0;
  for (const run of runs) for (const x of run.names) {
    const m = by.get(x.name) ?? new Map();
    by.set(x.name, m);
    x.pairs.forEach((pr, i) => {
      const e = m.get(pr.hanja);
      if (e) { e.count++; e.best = Math.min(e.best, i); if (pr.wishFit !== undefined) e.fits.push(pr.wishFit); }
      else m.set(pr.hanja, { pair: pr, count: 1, best: i, seen: seen++, fits: pr.wishFit !== undefined ? [pr.wishFit] : [] });
    });
  }
  return { names: [...by].map(([name, m]) => ({ name, pairs: [...m.values()].sort((a, b) => b.count - a.count || a.best - b.best || a.seen - b.seen)
    .map(e => (e.fits.length ? { ...e.pair, wishFit: Math.round(e.fits.reduce((x, y) => x + y, 0) / e.fits.length * 10) / 10 } : e.pair)) })) };
}

/** 검증에 걸린 짝만 버린다. 짝이 하나도 남지 않은 이름은 목록에서 빼서 '빠진 이름'으로 다시 묻게 한다. */
export function dropInvalidPairs(out: HanjaPairsOutput, names: string[], offered: Record<string, string[]>, opt: { wish?: boolean } = {}): { out: HanjaPairsOutput; dropped: string[] } {
  const dropped: string[] = [];
  const keep = out.names.filter(x => names.includes(x.name)).map(x => ({
    ...x,
    pairs: x.pairs.filter(p => {
      const ok = validateHanjaPairs({ names: [{ name: x.name, pairs: [p] }] }, [x.name], offered, opt).length === 0;
      if (!ok) dropped.push(`${x.name} ${p.hanja}`);
      return ok;
    }),
  })).filter(x => x.pairs.length);
  return { out: { names: keep }, dropped };
}
