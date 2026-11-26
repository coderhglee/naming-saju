import { readFileSync } from 'node:fs';
import { dataPath } from './load.js';

/** 대법원 상위 출생신고 이름 현황 (data/name_ranks.json). 연도·성별 상위 20개만 있다. */
export type Sex = 'M' | 'F';
interface Row { rank: number; name: string; count: number }
interface Raw { results: { year: number; gender: '1' | '2'; rows: Row[] }[] }
export interface Popularity {
  recent: { year: number; rank: number | null; count: number | null }[];
  best: { year: number; rank: number } | null;
  inTop20: boolean;
  genderShare: { M: number; F: number } | null;
  region?: RegionPopularity | null;
}

let cache: Map<string, Row[]> | undefined; let years: number[] = [];
function load(): Map<string, Row[]> {
  if (cache) return cache;
  const d = JSON.parse(readFileSync(dataPath('name_ranks.json'), 'utf8')) as Raw;
  cache = new Map();
  for (const r of d.results) cache.set(`${r.year}-${r.gender === '1' ? 'M' : 'F'}`, r.rows.filter(x => x.name !== '기타'));
  years = [...new Set(d.results.map(r => r.year))].sort((a, b) => a - b);
  return cache;
}
const find = (y: number, s: Sex, name: string) => load().get(`${y}-${s}`)?.find(x => x.name === name) ?? null;
export const statYears = () => { load(); return years; };

export function namePopularity(name: string, sex: Sex, recentYears = 6): Popularity {
  load();
  const recent = years.slice(-recentYears).map(y => { const x = find(y, sex, name); return { year: y, rank: x?.rank ?? null, count: x?.count ?? null }; });
  const all = years.map(y => ({ y, x: find(y, sex, name) })).filter(v => v.x);
  const best = all.length ? all.reduce((a, b) => (b.x!.rank < a.x!.rank ? b : a)) : null;
  let genderShare: Popularity['genderShare'] = null;
  const other: Sex = sex === 'F' ? 'M' : 'F';
  const both = years.filter(y => find(y, sex, name) && find(y, other, name));
  if (both.length) {
    const me = both.reduce((a, y) => a + find(y, sex, name)!.count, 0), ot = both.reduce((a, y) => a + find(y, other, name)!.count, 0);
    genderShare = { [sex]: me / (me + ot), [other]: ot / (me + ot) } as { M: number; F: number };
  }
  return { recent, best: best ? { year: best.y, rank: best.x!.rank } : null, inTop20: all.length > 0, genderShare };
}

/** 최근 recentYears년 중 한 해라도 maxRank위 안에 든 이름인가 */
export function isPopular(name: string, sex: Sex, recentYears: number, maxRank: number): { popular: boolean; hit?: { year: number; rank: number } } {
  load();
  for (const y of years.slice(-recentYears).reverse()) {
    const x = find(y, sex, name);
    if (x && x.rank <= maxRank) return { popular: true, hit: { year: y, rank: x.rank } };
  }
  return { popular: false };
}

/** 시도별 상위 20개 (data/name_ranks_region.json, 2017년 이후). 없으면 null. */
export interface RegionPopularity {
  years: [number, number];
  hits: number;
  sidoCount: number;
  best: { year: number; sido: string; rank: number; count: number } | null;
  home?: { sido: string; ranks: { year: number; rank: number | null }[] };
}
interface RegionRaw { regions: Record<string, string>; results: { year: number; gender: '1' | '2'; sido: string; rows: Row[] | null }[] }
export const MIN_REGION_TOTAL = 500;
let regionCache: RegionRaw | null | undefined;
function loadRegion(): RegionRaw | null {
  if (regionCache !== undefined) return regionCache;
  try { regionCache = JSON.parse(readFileSync(dataPath('name_ranks_region.json'), 'utf8')) as RegionRaw; } catch { regionCache = null; }
  return regionCache;
}

export function regionPopularity(name: string, sex: Sex, home?: string): RegionPopularity | null {
  const d = loadRegion();
  if (!d) return null;
  const g = sex === 'M' ? '1' : '2';
  // 집계가 MIN_REGION_TOTAL건 미만인 결과(행정구역 개편 직후 옛 코드로 남은 잔여분 등)는 순위가 의미 없어 뺀다
  const res = d.results.filter(r => r.gender === g && (r.rows ?? []).reduce((s, x) => s + x.count, 0) >= MIN_REGION_TOTAL);
  const ys = res.map(r => r.year);
  const hits = res.flatMap(r => (r.rows ?? []).filter(x => x.name === name).map(x => ({ year: r.year, sido: d.regions[r.sido], rank: x.rank, count: x.count })));
  const best = hits.length ? hits.reduce((a, b) => (b.rank < a.rank || (b.rank === a.rank && b.year > a.year) ? b : a)) : null;
  const out: RegionPopularity = { years: [Math.min(...ys), Math.max(...ys)], hits: hits.length, sidoCount: new Set(hits.map(h => h.sido)).size, best };
  const code = home ? Object.keys(d.regions).find(c => !d.regions[c].includes('(구)') && d.regions[c].startsWith(home)) : undefined;
  if (code) {
    const yrs = [...new Set(res.filter(r => r.sido === code).map(r => r.year))].sort((a, b) => a - b);
    out.home = { sido: d.regions[code], ranks: yrs.map(y => ({ year: y, rank: res.find(r => r.sido === code && r.year === y)?.rows?.find(x => x.name === name)?.rank ?? null })) };
  }
  return out;
}
