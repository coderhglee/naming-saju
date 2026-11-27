/*
 * 단어를 우리말샘에서 정확 일치로 찾아 data/dict_cache.json에 쌓는다. 이미 있는 단어는 건너뛴다.
 * - data/opendict_everyday.json(로컬 색인, scripts/build-opendict-index.py)이 있으면 API를 부르지 않고 색인에서 채운다.
 * - 없으면 우리말샘 오픈 API를 부른다(인증키 필요).
 * usage: tsx scripts/fetch-dict.ts <words.txt> [성 한글]
 *   words.txt의 각 이름과, 성을 주면 '성+이름'도 조회한다.
 * 인증키: 환경 변수 URIMALSAEM_KEY 또는 private/urimalsaem.key (커밋 금지)
 * 출처: 국립국어원 우리말샘 https://opendict.korean.go.kr (CC BY-SA 2.0 KR)
 * 빈도: data/raw/freq/ko_50k.txt (hermitdave/FrequencyWords 2018 ko, OpenSubtitles, CC BY-SA 4.0)가 있으면
 *   단어 그 자체와 '단어+조사' 어절 빈도를 합해 subtitleFreq로 저장한다. 없으면 null.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dataPath } from '../src/data/load.js';
import { loadLocalIndex, localSenses } from '../src/name/dict-local.js';

const [wordsPath, surname] = process.argv.slice(2);
const local = loadLocalIndex(dataPath('opendict_everyday.json'));
const key = process.env.URIMALSAEM_KEY ?? (existsSync('private/urimalsaem.key') ? readFileSync('private/urimalsaem.key', 'utf8').trim() : '');
if (!local && !key) throw new Error('로컬 색인도 인증키도 없음: scripts/build-opendict-index.py로 색인을 만들거나 URIMALSAEM_KEY 설정');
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
// 여러 프로세스가 동시에 돌아도 서로 덮어쓰지 않게, 저장 직전에 디스크 내용과 합친다
const save = () => {
  const disk = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : { entries: {} };
  cache.entries = { ...disk.entries, ...cache.entries };
  writeFileSync(cachePath, JSON.stringify(cache, null, 1));
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let done = 0;
if (local) {
  for (const w of words) cache.entries[w] = { senses: localSenses(local, w), subtitleFreq: subtitleFreq(w), from: `local ${local.version}` };
  if (words.length) save();
  console.log(`local ${words.length}, cached total ${Object.keys(cache.entries).length}`);
  process.exit(0);
}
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
  done++;
  if (done % 25 === 0) save(); // 중간 저장(끊겨도 이어서 조회)
  await sleep(700);
}
if (done) save();
console.log(`fetched ${done}, cached total ${Object.keys(cache.entries).length}`);
