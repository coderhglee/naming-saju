import { readFileSync } from 'node:fs';
import { dataPath } from './load.js';
import { MIN_REGION_TOTAL, type Sex } from './name-ranks.js';
import { decompose } from '../name/hangul.js';
import { dolimFits, type Dolim } from '../name/checks.js';

/*
 * 대법원 통계 이름을 음절로 쪼개 새 이름을 조합한다.
 * - 음절 빈도: 시도별 상위 20개(2017–2026, 집계 MIN_REGION_TOTAL건 이상)의 출생신고 건수를 자리(첫/끝)·성별로 합산
 * - 제외: 전국(2008–) 또는 시도별 상위 20위에 남녀 어느 쪽으로든 든 이름(집계 규모와 무관하게 모든 기록)
 * - 자연스러움: 두 음절이 각자 자리에서 쓰인 비율의 기하평균을 최댓값 대비 0~100으로
 * - 모음 겹침 제외: 받침 없는 첫 글자 뒤에 같은 모음의 ㅇ 음절(하아·지이)
 * - 점수 = 자연스러움 × 여아(또는 남아) 비율
 */
interface Row { rank: number; name: string; count: number }
interface Nat { results: { year: number; gender: '1' | '2'; rows: Row[] }[] }
interface Reg { results: { year: number; gender: '1' | '2'; sido: string; rows: Row[] | null }[] }
export interface SylCount { F: number; M: number }
export interface SyllableStats { first: Map<string, SylCount>; last: Map<string, SylCount> }
export interface Combo { name: string; first: string; last: string; firstCount: number; lastCount: number; naturalness: number; femaleShare: number; score: number }

/** 받침 없는 앞 음절 뒤에 같은 모음의 초성 ㅇ 음절이 오면 소리가 겹친다 */
export function vowelClash(a: string, b: string): boolean {
  const x = decompose(a), y = decompose(b);
  return !x.jong && y.cho === 'ㅇ' && x.jung === y.jung;
}
const isName = (n: string) => /^[가-힣]{2}$/.test(n);
let names: Set<string> | undefined; let stats: SyllableStats | undefined;

/** minTotal: 집계가 이보다 작은 시도·연도는 뺀다(빈도용). 제외 판정에는 0으로 모든 기록을 쓴다. */
function regionRows(minTotal: number): { sex: Sex; rows: Row[] }[] {
  const d = JSON.parse(readFileSync(dataPath('name_ranks_region.json'), 'utf8')) as Reg;
  return d.results.filter(r => r.rows && r.rows.reduce((s, x) => s + x.count, 0) >= minTotal)
    .map(r => ({ sex: (r.gender === '1' ? 'M' : 'F') as Sex, rows: r.rows!.filter(x => isName(x.name)) }));
}

/** 전국·시도별 상위 20위에 든 2음절 이름 전체(남녀) */
export function rankedNames(): Set<string> {
  if (names) return names;
  const nat = JSON.parse(readFileSync(dataPath('name_ranks.json'), 'utf8')) as Nat;
  names = new Set([...nat.results.flatMap(r => r.rows), ...regionRows(0).flatMap(r => r.rows)].map(x => x.name).filter(isName));
  return names;
}

export function syllableStats(): SyllableStats {
  if (stats) return stats;
  const first = new Map<string, SylCount>(), last = new Map<string, SylCount>();
  const add = (m: Map<string, SylCount>, s: string, sex: Sex, n: number) => { const c = m.get(s) ?? { F: 0, M: 0 }; c[sex] += n; m.set(s, c); };
  for (const r of regionRows(MIN_REGION_TOTAL)) for (const x of r.rows) { add(first, x.name[0], r.sex, x.count); add(last, x.name[1], r.sex, x.count); }
  stats = { first, last };
  return stats;
}

export function comboCandidates(sex: Sex, opt: { limit?: number; minShare?: number; dolim?: Dolim } = {}): Combo[] {
  const { first, last } = syllableStats();
  const ranked = rankedNames();
  const minShare = opt.minShare ?? 0.6;
  const tot = (m: Map<string, SylCount>) => [...m.values()].reduce((a, c) => a + c[sex], 0);
  const tf = tot(first), tl = tot(last);
  const firsts = [...first].filter(([, c]) => c[sex] > 0), lasts = [...last].filter(([, c]) => c[sex] > 0);
  const maxGeo = Math.sqrt(Math.max(...firsts.map(([, c]) => c[sex] / tf)) * Math.max(...lasts.map(([, c]) => c[sex] / tl)));
  const out: Combo[] = [];
  for (const [a, ca] of firsts) for (const [b, cb] of lasts) {
    const name = a + b;
    if (a === b || ranked.has(name) || vowelClash(a, b) || (opt.dolim && !dolimFits(name, opt.dolim))) continue;
    const mine = ca[sex] + cb[sex], all = ca.F + ca.M + cb.F + cb.M;
    const share = mine / all;
    if (share < minShare) continue;
    const naturalness = Math.round(Math.sqrt((ca[sex] / tf) * (cb[sex] / tl)) / maxGeo * 1000) / 10;
    out.push({ name, first: a, last: b, firstCount: ca[sex], lastCount: cb[sex], naturalness, femaleShare: Math.round((sex === 'F' ? share : 1 - share) * 1000) / 1000, score: Math.round(naturalness * share * 10) / 10 });
  }
  out.sort((x, y) => y.score - x.score || (x.name < y.name ? -1 : 1));
  return opt.limit ? out.slice(0, opt.limit) : out;
}
