/*
 * 우리말샘 오픈 API(국립국어원)로 단어를 정확 일치 검색해 data/dict_cache.json에 쌓는다. 이미 있는 단어는 건너뛴다.
 * usage: tsx scripts/fetch-dict.ts <words.txt> [성 한글]
 *   words.txt의 각 이름과, 성을 주면 '성+이름'도 조회한다.
 * 인증키: 환경 변수 URIMALSAEM_KEY 또는 private/urimalsaem.key (커밋 금지)
 * 출처: 국립국어원 우리말샘 https://opendict.korean.go.kr (CC BY-SA 2.0 KR)
 * 빈도: data/raw/freq/ko_50k.txt (hermitdave/FrequencyWords 2018 ko, OpenSubtitles, CC BY-SA 4.0)가 있으면
 *   단어 그 자체와 '단어+조사' 어절 빈도를 합해 subtitleFreq로 저장한다. 없으면 null.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dataPath } from '../src/data/load.js';

const [wordsPath, surname] = process.argv.slice(2);
const key = process.env.URIMALSAEM_KEY ?? (existsSync('private/urimalsaem.key') ? readFileSync('private/urimalsaem.key', 'utf8').trim() : '');
if (!key) throw new Error('인증키 없음: URIMALSAEM_KEY 또는 private/urimalsaem.key');
const cachePath = dataPath('dict_cache.json');
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : { source: '국립국어원 우리말샘 오픈 API (https://opendict.korean.go.kr), CC BY-SA 2.0 KR', query: 'advanced=y target=1(표제어) method=exact', entries: {} };
const names = readFileSync(wordsPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const FREQ = dataPath('raw/freq/ko_50k.txt');
const freq = existsSync(FREQ) ? new Map(readFileSync(FREQ, 'utf8').split('\n').map(l => l.trim().split(' ')).filter(x => x.length === 2).map(([w, n]) => [w, Number(n)] as [string, number])) : null;
const JOSA = ['', '을', '를', '이', '가', '은', '는', '의', '에', '도', '로', '으로', '와', '과'];
const subtitleFreq = (w: string) => (freq ? JOSA.reduce((s, j) => s + (freq.get(w + j) ?? 0), 0) : null);
cache.freqSource = freq ? 'hermitdave/FrequencyWords 2018 ko_50k (OpenSubtitles), CC BY-SA 4.0. 단어+조사 어절 합산' : cache.freqSource;
for (const [w, v] of Object.entries(cache.entries) as [string, any][]) {
  if (Array.isArray(v)) cache.entries[w] = { senses: v, subtitleFreq: subtitleFreq(w) };
  else if (v.subtitleFreq == null && freq) v.subtitleFreq = subtitleFreq(w);
}
const words = [...new Set(names.flatMap(n => (surname ? [n, surname + n] : [n])))].filter(w => !(w in cache.entries));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let done = 0;
for (const w of words) {
  const u = new URL('https://opendict.korean.go.kr/api/search');
  Object.entries({ key, q: w, req_type: 'json', num: '100', advanced: 'y', target: '1', method: 'exact' }).forEach(([k, v]) => u.searchParams.set(k, v));
  const res = await fetch(u);
  const d = await res.json() as any;
  if (d.error) throw new Error(`API 오류 ${d.error.error_code}: ${d.error.message} (${w})`);
  const items = (d.channel?.item ?? []) as any[];
  cache.entries[w] = { senses: items.flatMap(it => [].concat(it.sense).map((s: any) => ({
    word: it.word, pos: s.pos ?? null, type: s.type, cat: s.cat ?? null, origin: s.origin ?? null, definition: String(s.definition).trim(), link: s.link,
  }))), subtitleFreq: subtitleFreq(w) };
  cache.fetchedAt = new Date().toISOString();
  writeFileSync(cachePath, JSON.stringify(cache, null, 1));
  done++;
  await sleep(700);
}
writeFileSync(cachePath, JSON.stringify(cache, null, 1));
console.log(`fetched ${done}, cached total ${Object.keys(cache.entries).length}`);
