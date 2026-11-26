/*
 * 작명가 LLM 판단 ①: 이름다움 심사 (PoC)
 * usage: tsx scripts/llm-naturalness.ts <names.txt> <surname> <F|M> <birthYear> <out.json> [--model opus|sonnet|haiku] [--prompt prompts/namer/x.md] [--tag 반복번호]
 * - 프롬프트: prompts/namer/naturalness.md (세션 맥락 없이 이 파일과 입력 JSON만으로 판단)
 * - 호출: `claude -p` 헤드리스(로그인한 구독 사용, API 키 불필요). 나중에 SDK 호출로 바꿀 자리.
 * - 검증: 입력 이름 집합과 출력 이름 집합이 같아야 하고, 등급은 상/중/하
 * - 기록: private/llm-runs/naturalness-<hash>.json (같은 프롬프트·입력이면 다시 부르지 않음)
 * 개인정보: 성·성별·출생 연도만 보낸다.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const model = flag('--model', 'opus'), promptFile = flag('--prompt', 'prompts/namer/naturalness.md'), tag = flag('--tag', '');
const [namesPath, surname, sex, birthYear, outPath] = argv;
const prompt = readFileSync(promptFile, 'utf8');
const names = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const input = { surname, sex, birthYear: Number(birthYear), names };
const hash = createHash('sha256').update(prompt + JSON.stringify(input) + model + tag).digest('hex').slice(0, 12);
const runPath = `private/llm-runs/naturalness-${hash}.json`;

type Rating = { name: string; grade?: '상' | '중' | '하'; score?: number; reason: string };
/** 점수형(v3) 응답은 등급으로도 바꿔 둔다: 70 이상 상, 40~69 중, 40 미만 하 */
export const gradeOf = (s: number): '상' | '중' | '하' => (s >= 70 ? '상' : s >= 40 ? '중' : '하');
function validate(out: any): string[] {
  const p: string[] = [];
  if (!out || !Array.isArray(out.ratings)) return ['ratings 배열 없음'];
  const got = new Set<string>();
  for (const r of out.ratings) {
    if (!names.includes(r.name)) p.push(`입력에 없는 이름: ${r.name}`);
    if (r.score !== undefined ? !(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100) : !['상', '중', '하'].includes(r.grade)) p.push(`등급·점수 오류: ${r.name} ${r.grade ?? r.score}`);
    if (typeof r.reason !== 'string' || !r.reason.trim()) p.push(`이유 없음: ${r.name}`);
    if (got.has(r.name)) p.push(`중복: ${r.name}`);
    got.add(r.name);
  }
  for (const n of names) if (!got.has(n)) p.push(`빠진 이름: ${n}`);
  return p;
}

function call(inp: typeof input) {
  const raw = execFileSync('claude', ['-p', JSON.stringify(inp), '--system-prompt', prompt, '--model', model, '--output-format', 'json', '--max-turns', '1'],
    { env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 << 20, timeout: 600_000 }).toString('utf8');
  const res = JSON.parse(raw);
  const text = String(res.result).replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { output: JSON.parse(text), model: Object.keys(res.modelUsage ?? {}) };
}
let run: any;
if (existsSync(runPath)) run = JSON.parse(readFileSync(runPath, 'utf8'));
else {
  const r = call(input);
  run = { task: 'naturalness', promptFile, requestedModel: model, tag, hash, at: new Date().toISOString(), model: r.model, input, output: r.output, problems: validate(r.output) };
  writeFileSync(runPath, JSON.stringify(run, null, 1));
}
// 이름을 빠뜨리기만 한 경우: 빠진 이름만 같은 프롬프트로 다시 물어 합친다(최대 2번, 기록에 남김)
for (let i = 0; i < 2 && run.problems.length && run.problems.every((x: string) => x.startsWith('빠진 이름')); i++) {
  const missing = run.problems.map((x: string) => x.replace('빠진 이름: ', ''));
  const r = call({ ...input, names: missing });
  const add = (r.output.ratings ?? []).filter((x: Rating) => missing.includes(x.name));
  run.output.ratings.push(...add);
  run.repairs = [...(run.repairs ?? []), { at: new Date().toISOString(), asked: missing, got: add.map((x: Rating) => x.name) }];
  run.problems = validate(run.output);
  writeFileSync(runPath, JSON.stringify(run, null, 1));
}
if (run.problems.length) { console.error('검증 실패:', run.problems.slice(0, 10)); process.exit(1); }
const ratings = Object.fromEntries((run.output.ratings as Rating[]).map(r => [r.name, { grade: r.grade ?? gradeOf(r.score!), ...(r.score !== undefined ? { score: r.score } : {}), reason: r.reason, model: String(run.model) }]));
writeFileSync(outPath, JSON.stringify(ratings, null, 1));
const c = { 상: 0, 중: 0, 하: 0 } as Record<string, number>;
for (const r of run.output.ratings as Rating[]) c[r.grade ?? gradeOf(r.score!)]++;
console.log(`${names.length} names rated (run ${hash}, model ${run.model}):`, c);
