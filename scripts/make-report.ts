/*
 * 신청서 하나로 이름 후보 생성 → 사전 조회 → 한자 배정 → 작명가 심사 → 채점·리포트를 한 번에 실행한다.
 * usage: tsx scripts/make-report.ts <신청서.json> <출력폴더> [--picks <hanja-picks.json>] [--hanja-k 10]
 *          [--limit 0(전체)] [--namer off|filter|bonus|blend] [--bonus-sang 10] [--bonus-jung 0] [--weight 0.6] [--min-score 72] [--runs 2]
 *          [--model opus] [--prompt prompts/namer/naturalness-v3.md]
 * - 성별·성·출생 연도는 신청서에서 읽는다. 부모·웃어른 칸은 파이프라인이 피할 이름으로 바꾼다.
 * - 생각해 둔 이름은 신청서 candidates에 mine: true로 넣어 두면 그대로 함께 채점한다.
 * - 한자 배정(③): --picks를 주면 그 파일을 쓰고(없는 음절이 있으면 멈춤), 안 주면 작명가 LLM이 음절마다 고른다(scripts/llm-hanja.ts).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { comboCandidates } from '../src/data/syllable-combos.js';
import { sexOf } from '../src/pipeline.js';
import { mergeRuns } from '../src/llm/namer.js';
import type { NamingInput } from '../src/types.js';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
let picks = flag('--picks', ''); const hanjaK = flag('--hanja-k', '10'); const limit = Number(flag('--limit', '0')), namer = flag('--namer', 'blend');
const bonus = { 상: Number(flag('--bonus-sang', '10')), 중: Number(flag('--bonus-jung', '0')) };
const weight = Number(flag('--weight', '0.6')), minScore = Number(flag('--min-score', '72')), runs = Number(flag('--runs', '2'));
const model = flag('--model', 'opus'), prompt = flag('--prompt', 'prompts/namer/naturalness-v3.md');
const [inPath, outDir] = argv;
if (!inPath || !outDir) throw new Error('usage: <신청서.json> <출력폴더> [--picks <hanja-picks.json>] [...]');
mkdirSync(outDir, { recursive: true });
const input = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
const sex = sexOf(input.gender);
if (!sex) throw new Error('신청서에 성별(남/여)이 필요함');
const p = (f: string) => join(outDir, f);
const tsx = (...a: string[]) => execFileSync('npx', ['tsx', ...a], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

// ① 후보
const list = comboCandidates(sex, { limit: limit || undefined });
const mine = input.candidates.filter(c => c.mine);
const names = [...new Set(list.map(c => c.name))];
writeFileSync(p('names.txt'), names.join('\n') + '\n');
writeFileSync(p('sources.json'), JSON.stringify(Object.fromEntries(list.map(c => [c.name,
  `음절 조합: '${c.first}'(이름 첫 글자 ${c.firstCount.toLocaleString('ko-KR')}건) + '${c.last}'(끝 글자 ${c.lastCount.toLocaleString('ko-KR')}건). 전국·시도별 상위 20위 기록 없음`])), null, 1));
console.log(`① 후보 ${names.length}개 (+ 생각해 둔 이름 ${mine.length}개)`);

// ② 사전
if (input.options?.excludeWords) console.log('② ' + tsx('scripts/fetch-dict.ts', p('names.txt'), input.surname.hangul));

// ③ 한자
if (!picks) {
  picks = p('hanja-picks.json');
  console.log('③-1 ' + tsx('scripts/llm-hanja.ts', inPath, p('names.txt'), picks, '--model', model, '--k', hanjaK));
}
const pk = JSON.parse(readFileSync(picks, 'utf8')) as Record<string, string[]>;
const missing = [...new Set(names.flatMap(n => [...n]))].filter(s => !pk[s]?.length);
if (missing.length) { console.error(`③ 한자 선택이 없는 음절: ${missing.join(' ')} — picks 파일에 추가 필요`); process.exit(2); }
const base = { ...input, candidates: [] };
writeFileSync(p('input-base.json'), JSON.stringify(base, null, 1));
console.log('③ ' + tsx('scripts/suggest-hanja.ts', p('input-base.json'), p('names.txt'), p('input-scored.json'), '2', picks, p('sources.json')));
const scored = JSON.parse(readFileSync(p('input-scored.json'), 'utf8')) as NamingInput;
scored.candidates = [...mine, ...scored.candidates];

// ⑤ 작명가 심사
if (namer !== 'off') {
  // 같은 프롬프트로 runs번 심사해 평균 낸다(회차 태그: '', r2, r3 … 결과는 private/llm-runs에 캐시)
  const all = Array.from({ length: runs }, (_, i) => {
    const f = p(`namer-${i + 1}.json`);
    console.log(`⑤-${i + 1} ` + tsx('scripts/llm-naturalness.ts', p('names.txt'), input.surname.hangul, sex, String(input.birth.year), f, '--model', model, '--prompt', prompt, ...(i ? ['--tag', `r${i + 1}`] : [])));
    return JSON.parse(readFileSync(f, 'utf8'));
  });
  scored.namerGrades = mergeRuns(all);
  writeFileSync(p('namer.json'), JSON.stringify(scored.namerGrades, null, 1));
  scored.options = { ...scored.options, namer: namer === 'filter' ? { mode: 'filter' } : namer === 'blend' ? { mode: 'blend', weight, minScore } : { mode: 'bonus', bonus } };
}
delete (scored as any)._generated;
writeFileSync(p('input-final.json'), JSON.stringify(scored, null, 1));

// ④⑥ 채점·리포트
console.log('④⑥ ' + tsx('src/cli.ts', p('input-final.json'), p('report.html'), '--json', p('result.json'), '--simple', p('이름풀이.html')));
if (!existsSync(p('이름풀이.html'))) process.exit(1);
