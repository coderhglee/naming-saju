import { existsSync, readFileSync } from 'node:fs';
import { dataPath } from '../data/load.js';
import type { Note } from '../types.js';

/*
 * 같은 소리의 단어 검사. 데이터: data/dict_cache.json (scripts/fetch-dict.ts로 미리 조회)
 * - 사전: 국립국어원 우리말샘 오픈 API, 표제어 정확 일치
 * - 일상 단어(everyday): 범주 '일반어'이고 전문 분야(cat)가 없으며 표제어(합성 표시 하이픈 제거)가 검색어와 같은 뜻(어미 '-소서' 등 제외)
 * - 자주 쓰는 말: 자막 빈도(OpenSubtitles 기반, 단어+조사 어절 합)가 COMMON_FREQ 이상
 */
export const COMMON_FREQ = 100;
export const DICT_SOURCE = '국립국어원 우리말샘(CC BY-SA 2.0 KR), 자막 빈도: hermitdave/FrequencyWords(CC BY-SA 4.0)';
export interface Sense { word: string; pos: string | null; type: string; cat: string | null; origin: string | null; definition: string; link?: string }
export interface DictInfo { everyday: Sense[]; subtitleFreq: number | null }

let cache: Record<string, { senses: Sense[]; subtitleFreq: number | null }> | undefined;
function load() {
  if (cache) return cache;
  const p = dataPath('dict_cache.json');
  cache = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).entries : {};
  return cache!;
}

/** 조회하지 않은 단어는 undefined */
export function dictInfo(word: string): DictInfo | undefined {
  const e = load()[word];
  if (!e) return undefined;
  // 앞뒤 하이픈은 어미·접사(-소서), 안쪽 하이픈·^는 합성어·띄어쓰기 표시(이유-서)
  const same = (w: string) => !/^-|-$/.test(w) && w.replace(/[-^]/g, '') === word;
  return { everyday: e.senses.filter(s => s.type === '일반어' && !s.cat && same(s.word)), subtitleFreq: e.subtitleFreq };
}

const brief = (ss: Sense[], n = 8) => ss.slice(0, n).map(s => { const d = s.definition.replace(/<[^>]+>|&lt;.*?&gt;/g, '').split(/[.。]/)[0]; return `${s.origin ? s.origin + ' ' : ''}${d.length > 18 ? d.slice(0, 18) + '…' : d}`; }).join('; ') + (ss.length > n ? ` 외 ${ss.length - n}개` : '');

export interface WordCheck { exclude?: string; warnings: Note[] }
export function wordCheck(given: string, full: string): WordCheck {
  const g = dictInfo(given), f = dictInfo(full);
  const warnings: Note[] = [];
  let exclude: string | undefined;
  if (f?.everyday.length) {
    warnings.push({ code: 'DICT_FULLNAME', message: `성까지 붙이면 '${full}'라는 단어와 소리가 같음: ${brief(f.everyday)}`, source: DICT_SOURCE });
    exclude = `성까지 붙이면 '${full}'라는 단어가 됨(${brief(f.everyday, 1)})`;
  }
  if (g?.everyday.length) {
    const common = (g.subtitleFreq ?? 0) >= COMMON_FREQ;
    warnings.push({ code: 'DICT_WORD', message: `'${given}'와 소리가 같은 단어${common ? `(자주 쓰는 말, 자막 빈도 ${g.subtitleFreq})` : ''}: ${brief(g.everyday)}`, source: DICT_SOURCE });
    if (common && !exclude) exclude = `'${given}'는 자주 쓰는 말(자막 빈도 ${g.subtitleFreq})과 소리가 같음: ${brief(g.everyday, 1)}`;
  }
  if (!g) warnings.push({ code: 'DICT_UNCHECKED', message: `'${given}'는 사전 조회를 하지 않음(scripts/fetch-dict.ts)`, source: DICT_SOURCE });
  return { exclude, warnings };
}
