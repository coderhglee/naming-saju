/*
 * 한글 이름 목록에 한자를 자동 배정해 후보 파일을 만든다.
 * usage: tsx scripts/suggest-hanja.ts <input.json> <names.txt> <out.json> [k=2] [picks.json]
 *  - picks.json(선택): {음절: [한자…]} 사람/LLM이 뜻을 보고 고른 글자. 주면 이 목록만 쓰고 검사(인명용·뜻 경고)는 그대로 한다.
 *  - names.txt: 한 줄에 한글 이름 하나 (성 제외)
 *  - 음절마다 인명용 한자 중 (1) KS X 1001 수록(Unihan kHangul 출처 0) (2) 뜻 경고·흉자 아님 (3) 모든 용신 해석에서의
 *    (역할 가중치 × 강약 가중치) 최솟값이 높은 순으로 k개를 골라 조합한다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dataPath, loadInmyeong } from '../src/data/load.js';
import { runPipeline } from '../src/pipeline.js';
import { jawonOf } from '../src/name/jawon.js';
import { meaningWarnings } from '../src/name/meaning.js';
import { BAD_CHARS } from '../src/name/checks.js';
import { ROLE_W } from '../src/name/score.js';
import { syllables } from '../src/name/hangul.js';
import type { NamingInput } from '../src/types.js';

const [inPath, namesPath, outPath, kArg, picksPath, sourcesPath] = process.argv.slice(2);
const sources = sourcesPath ? JSON.parse(readFileSync(sourcesPath, 'utf8')) as Record<string, string> : {};
const picks = picksPath ? JSON.parse(readFileSync(picksPath, 'utf8')) as Record<string, string[]> : null;
const K = Number(kArg ?? 2);
const input = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
const names = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const sets = runPipeline({ ...input, candidates: [] }).sets;

const ksx = new Set<string>();
const readings = execFileSync('unzip', ['-p', dataPath('raw/Unihan.zip'), 'Unihan_Readings.txt'], { maxBuffer: 64 << 20 }).toString('utf8');
for (const line of readings.split('\n')) {
  if (!line.includes('\tkHangul\t')) continue;
  const [cp, , v] = line.split('\t');
  if (v.split(' ').some(tok => /:[^ ]*0/.test(tok))) ksx.add(String.fromCodePoint(parseInt(cp.slice(2), 16)));
}

const inm = [...loadInmyeong().values()];
const charScore = (ch: string) => {
  const j = jawonOf(ch);
  if (!j.el) return -Infinity;
  return Math.min(...sets.map(s => ROLE_W[s.roles[j.el!]] * j.weight));
};
const cache = new Map<string, string[]>();
function pick(syl: string): string[] {
  if (cache.has(syl)) return cache.get(syl)!;
  if (picks) {
    const ok = (picks[syl] ?? []).filter(ch => loadInmyeong().get(ch)?.readings.includes(syl) && meaningWarnings(ch).length === 0 && !BAD_CHARS.includes(ch));
    cache.set(syl, ok);
    return ok;
  }
  const cands = inm.filter(e => e.status === 'ok' && e.readings.includes(syl) && ksx.has(e.hanja) && !BAD_CHARS.includes(e.hanja) && meaningWarnings(e.hanja).length === 0)
    .map(e => ({ ch: e.hanja, s: charScore(e.hanja) }))
    .filter(x => x.s > -Infinity)
    .sort((a, b) => b.s - a.s || a.ch.codePointAt(0)! - b.ch.codePointAt(0)!)
    .slice(0, K).map(x => x.ch);
  cache.set(syl, cands);
  return cands;
}

const out: { hangul: string; hanja: string; source?: string; mine?: boolean }[] = [];
for (const n of names) {
  const parts = syllables(n).map(pick);
  if (parts.some(p => !p.length)) { console.error(`한자 없음: ${n}`); continue; }
  let combos = [''];
  for (const p of parts) combos = combos.flatMap(c => p.map(ch => c + ch));
  for (const h of combos) out.push({ hangul: n, hanja: h, ...(sources[n] ? { source: sources[n] } : {}) });
}
writeFileSync(outPath, JSON.stringify({ ...input, candidates: out, _generated: `names ${names.length}, k=${K}, KS X 1001 only, no meaning warnings` }, null, 1));
console.log(`${names.length} names → ${out.length} candidates`);
