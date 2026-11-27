/*
 * 작명가 LLM 판단 ③: 음절별 한자 고르기
 * usage: tsx scripts/llm-hanja.ts <신청서.json> <names.txt> <out-picks.json> [--model opus] [--k 10] [--prompt prompts/namer/hanja.md] [--tag 반복번호]
 * - 로직이 음절마다 후보 k자(인명용·KS X 1001·뜻 경고 없음, 사주 적합도 순)와 훈음·오행·적합도를 만든다.
 * - LLM은 그 목록 안에서 1~2자와 이유를 고른다. 검증: 목록 밖 한자·빠진 음절·개수·이유.
 * - 기록: private/llm-runs/hanja-<hash>.json (같은 프롬프트·입력이면 다시 부르지 않음)
 * - 출력: suggest-hanja.ts가 읽는 picks 형식 {음절: [한자…]} + _reasons
 * 개인정보: 성별과 한자 후보(적합도 숫자 포함)만 보낸다. 생년월일시·이름·가족은 보내지 않는다.
 */
import { createHash } from 'node:crypto';
import { firstWrite } from '../src/llm/claude-cli.js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runPipeline, sexOf } from '../src/pipeline.js';
import { offerHanja } from '../src/data/hanja-offer.js';
import { toPicks, validateHanjaPicks } from '../src/llm/hanja.js';
import type { NamingInput } from '../src/types.js';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const model = flag('--model', 'opus'), K = Number(flag('--k', '10')), promptFile = flag('--prompt', 'prompts/namer/hanja.md'), tag = flag('--tag', '');
const [inPath, namesPath, outPath] = argv;
const prompt = readFileSync(promptFile, 'utf8');
const nInput = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
const sets = runPipeline({ ...nInput, candidates: [] }).sets;
const names = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const syls = [...new Set(names.flatMap(n => [...n]))].sort();
const options = Object.fromEntries(syls.map(s => [s, offerHanja(s, sets, K)]));
const empty = syls.filter(s => !options[s].length);
if (empty.length) console.error(`후보 한자가 없는 음절: ${empty.join(' ')}`);
const input = { sex: sexOf(nInput.gender), syllables: syls.filter(s => options[s].length).map(s => ({ syllable: s, options: options[s] })) };
const offered = Object.fromEntries(input.syllables.map(x => [x.syllable, x.options.map(o => o.hanja)]));
const hash = createHash('sha256').update(prompt + JSON.stringify(input) + model + tag).digest('hex').slice(0, 12);
mkdirSync('private/llm-runs', { recursive: true });
const runPath = `private/llm-runs/hanja-${hash}.json`;

function call(inp: typeof input) {
  const raw = execFileSync('claude', ['-p', JSON.stringify(inp), '--system-prompt', prompt, '--model', model, '--output-format', 'json', '--max-turns', '1'],
    { env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 << 20, timeout: 900_000 }).toString('utf8');
  const res = JSON.parse(raw);
  const text = String(res.result).replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { output: JSON.parse(text), model: Object.keys(res.modelUsage ?? {}) };
}
let run: any;
if (existsSync(runPath)) run = JSON.parse(readFileSync(runPath, 'utf8'));
else {
  const r = call(input);
  run = { task: 'hanja', promptFile, requestedModel: model, tag, hash, at: new Date().toISOString(), model: r.model, input, output: r.output, problems: validateHanjaPicks(r.output, offered) };
  run = firstWrite(runPath, run);
}
// 음절을 빠뜨리기만 한 경우: 빠진 음절만 다시 물어 합친다(최대 2번)
for (let i = 0; i < 2 && run.problems.length && run.problems.every((x: string) => x.startsWith('빠진 음절')); i++) {
  const missing = run.problems.map((x: string) => x.replace('빠진 음절: ', ''));
  const r = call({ ...input, syllables: input.syllables.filter(x => missing.includes(x.syllable)) });
  const add = (r.output.picks ?? []).filter((x: any) => missing.includes(x.syllable));
  run.output.picks.push(...add);
  run.repairs = [...(run.repairs ?? []), { at: new Date().toISOString(), asked: missing, got: add.map((x: any) => x.syllable) }];
  run.problems = validateHanjaPicks(run.output, offered);
  writeFileSync(runPath, JSON.stringify(run, null, 1));
}
if (run.problems.length) { console.error('검증 실패:', run.problems.slice(0, 10)); process.exit(1); }
const picks = toPicks(run.output);
const reasons = Object.fromEntries(run.output.picks.map((x: any) => [x.syllable, x.reason]));
writeFileSync(outPath, JSON.stringify({ _note: `작명가 LLM(${run.model}) 한자 고르기, run ${hash}, 후보 ${K}자 중 1~2자`, ...picks, _reasons: reasons }, null, 1));
console.log(`${syls.length}개 음절 한자 선택 (run ${hash}, model ${run.model})`);
