/*
 * 신청서 하나로 이름 후보 생성 → 작명가 심사 → 사전 조회 → 한자 짝 고르기 → 채점·리포트를 한 번에 실행한다.
 * usage: tsx scripts/make-report.ts <신청서.json> <출력폴더> [--picks <hanja-picks.json>]
 *          [--limit 0(전체)] [--namer off|filter|bonus|blend] [--bonus-sang 10] [--bonus-jung 0] [--weight 0.6] [--min-score 65] [--soft-min 72] [--soft-penalty 1] [--runs 3] [--pair-runs 3]
 *          [--model opus] [--pair-model (기본: --model)] [--namer-batch 0|40] [--prompt prompts/namer/naturalness-v3.md] [--incognito]
 *   --model은 이름다움 심사(기본 LLM_NAMER_MODEL, 없으면 opus), --pair-model은 한자 짝 고르기(기본 LLM_PAIR_MODEL, 없으면 --model).
 *   호출처는 LLM_PROVIDER(openai-compatible|claude-cli)로 고른다. 설정은 환경 변수 또는 .dev.vars(.dev.vars.example 참고).
 * - --incognito: 시크릿 모드. LLM 실행 기록(private/llm-runs)을 읽지도 쓰지도 않고 매번 새로 부른다.
 *   claude 호출은 항상 --no-session-persistence라 대화 기록도 남지 않는다. 결과물은 출력 폴더에만 남는다.
 * - 성별·성·출생 연도는 신청서에서 읽는다. 부모·웃어른 칸은 파이프라인이 피할 이름으로 바꾼다.
 * - 생각해 둔 이름은 신청서 candidates에 mine: true로 넣어 두면 그대로 함께 채점한다.
 * - 순서: ① 후보 → ⑤ 이름다움 심사 → (통과한 이름만) ② 사전 조회 → ③ 한자 → ④⑥ 채점·리포트
 * - 한자(③): 기본은 작명가가 이름마다 뜻이 이어지는 짝 1~5개를 고르고(scripts/llm-hanja-pairs.ts), 그 가운데 순위는 수리·사주 채점이 정한다.
 *   --picks를 주면 음절별 한자 목록으로 조합한다(없는 음절이 있으면 멈춤).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { comboCandidates } from '../src/data/syllable-combos.js';
import { namerScore, sexOf } from '../src/pipeline.js';
import { mergeRuns } from '../src/llm/namer.js';
import { llmVar } from '../src/llm/provider.js';
import type { NamingInput } from '../src/types.js';

const argv = process.argv.slice(2);
if (argv.includes('--incognito')) { argv.splice(argv.indexOf('--incognito'), 1); process.env.NAMER_INCOGNITO = '1'; }
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const picks = flag('--picks', ''); const limit = Number(flag('--limit', '0')), namer = flag('--namer', 'blend');
const bonus = { 상: Number(flag('--bonus-sang', '10')), 중: Number(flag('--bonus-jung', '0')) };
const weight = Number(flag('--weight', '0.6')), minScore = Number(flag('--min-score', '65')), softMin = Number(flag('--soft-min', '72')), softPenalty = Number(flag('--soft-penalty', '1')), runs = Number(flag('--runs', '3')), pairRuns = flag('--pair-runs', '3');
const model = flag('--model', llmVar('LLM_NAMER_MODEL') ?? 'opus'), pairModel = flag('--pair-model', '') || llmVar('LLM_PAIR_MODEL') || model, namerBatch = flag('--namer-batch', '0'), prompt = flag('--prompt', 'prompts/namer/naturalness-v3.md');
const [inPath, outDir] = argv;
if (!inPath || !outDir) throw new Error('usage: <신청서.json> <출력폴더> [--picks <hanja-picks.json>] [...]');
mkdirSync(outDir, { recursive: true });
const input = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
const sex = sexOf(input.gender);
if (!sex) throw new Error('신청서에 성별(남/여)이 필요함');
const p = (f: string) => join(outDir, f);
const tsx = (...a: string[]) => execFileSync('npx', ['tsx', ...a], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

// ① 후보
const list = comboCandidates(sex, { limit: limit || undefined, dolim: input.dolim }); // 돌림자가 있으면 그 자리가 맞는 이름만
const mine = input.candidates.filter(c => c.mine);
const names = [...new Set(list.map(c => c.name))];
writeFileSync(p('names.txt'), names.join('\n') + '\n');
writeFileSync(p('sources.json'), JSON.stringify(Object.fromEntries(list.map(c => [c.name,
  `음절 조합: '${c.first}'(이름 첫 글자 ${c.firstCount.toLocaleString('ko-KR')}건) + '${c.last}'(끝 글자 ${c.lastCount.toLocaleString('ko-KR')}건). 전국·시도별 상위 20위 기록 없음`])), null, 1));
console.log(`① 후보 ${names.length}개 (+ 생각해 둔 이름 ${mine.length}개)`);

// ⑤ 작명가 심사(이름다움): 한자를 붙이기 전에 한글 이름만 심사한다
let grades: NamingInput['namerGrades'];
if (namer !== 'off') {
  // 같은 프롬프트로 runs번 심사해 평균 낸다(회차 태그: '', r2, r3 … 결과는 private/llm-runs에 캐시)
  const all = Array.from({ length: runs }, (_, i) => {
    const f = p(`namer-${i + 1}.json`);
    console.log(`⑤-${i + 1} ` + tsx('scripts/llm-naturalness.ts', p('names.txt'), input.surname.hangul, sex, String(input.birth.year), f, '--model', model, '--prompt', prompt, ...(i ? ['--tag', `r${i + 1}`] : []), ...(namerBatch !== '0' ? ['--batch', namerBatch] : [])));
    return JSON.parse(readFileSync(f, 'utf8'));
  });
  grades = mergeRuns(all);
  writeFileSync(p('namer.json'), JSON.stringify(grades, null, 1));
}
// 심사를 통과한 이름에만 한자를 붙인다(어차피 NAMER_LOW로 빠질 이름에 LLM을 쓰지 않음)
const pass = (n: string) => !grades || !grades[n] || (namer === 'blend' ? namerScore(grades[n]) >= minScore : grades[n].grade !== '하');
const kept = names.filter(pass);
writeFileSync(p('names-kept.txt'), kept.join('\n') + '\n');
const sources = JSON.parse(readFileSync(p('sources.json'), 'utf8')) as Record<string, string>;

// ② 사전: 심사를 통과한 이름(과 생각해 둔 이름)만 조회한다. 떨어진 이름은 어차피 리포트에서 빠진다.
if (input.options?.excludeWords) {
  writeFileSync(p('names-dict.txt'), [...new Set([...kept, ...mine.map(c => c.hangul)])].join('\n') + '\n');
  console.log('② ' + tsx('scripts/fetch-dict.ts', p('names-dict.txt'), input.surname.hangul));
}

// ③ 한자: 기본은 작명가가 이름마다 뜻이 이어지는 짝을 고른다. --picks를 주면 음절별 목록으로 조합한다(예전 방식).
const base = { ...input, candidates: [] };
writeFileSync(p('input-base.json'), JSON.stringify(base, null, 1));
let scored: NamingInput;
if (picks) {
  const pk = JSON.parse(readFileSync(picks, 'utf8')) as Record<string, string[]>;
  const missing = [...new Set(kept.flatMap(n => [...n]))].filter(s => !pk[s]?.length);
  if (missing.length) { console.error(`③ 한자 선택이 없는 음절: ${missing.join(' ')} — picks 파일에 추가 필요`); process.exit(2); }
  console.log('③ ' + tsx('scripts/suggest-hanja.ts', p('input-base.json'), p('names-kept.txt'), p('input-scored.json'), '2', picks, p('sources.json')));
  scored = JSON.parse(readFileSync(p('input-scored.json'), 'utf8')) as NamingInput;
} else {
  console.log(`③ 심사 통과 ${kept.length}개 → ` + tsx('scripts/llm-hanja-pairs.ts', inPath, p('names-kept.txt'), p('hanja-pairs.json'), '--model', pairModel, '--runs', pairRuns));
  const pairs = JSON.parse(readFileSync(p('hanja-pairs.json'), 'utf8')) as NamingInput['candidates'];
  scored = { ...base, candidates: pairs.map(c => ({ ...c, ...(sources[c.hangul] ? { source: sources[c.hangul] } : {}) })) };
}
scored.candidates = [...mine, ...scored.candidates];
if (grades) {
  scored.namerGrades = grades;
  scored.options = { ...scored.options, namer: namer === 'filter' ? { mode: 'filter' } : namer === 'blend' ? { mode: 'blend', weight, minScore, softMin, softPenalty } : { mode: 'bonus', bonus } };
}
delete (scored as any)._generated;
writeFileSync(p('input-final.json'), JSON.stringify(scored, null, 1));

// ④⑥ 채점·리포트
console.log('④⑥ ' + tsx('src/cli.ts', p('input-final.json'), p('report.html'), '--json', p('result.json'), '--simple', p('이름풀이.html')));
if (!existsSync(p('이름풀이.html'))) process.exit(1);
