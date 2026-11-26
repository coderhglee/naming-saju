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
