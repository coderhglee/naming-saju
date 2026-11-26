/*
 * 작명가 LLM 판단 ①: 이름다움 심사 (PoC)
 * usage: tsx scripts/llm-naturalness.ts <names.txt> <surname> <F|M> <birthYear> <out.json>
 * - 프롬프트: prompts/namer/naturalness.md (세션 맥락 없이 이 파일과 입력 JSON만으로 판단)
 * - 호출: `claude -p` 헤드리스(로그인한 구독 사용, API 키 불필요). 나중에 SDK 호출로 바꿀 자리.
 * - 검증: 입력 이름 집합과 출력 이름 집합이 같아야 하고, 등급은 상/중/하
 * - 기록: private/llm-runs/naturalness-<hash>.json (같은 프롬프트·입력이면 다시 부르지 않음)
 * 개인정보: 성·성별·출생 연도만 보낸다.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [namesPath, surname, sex, birthYear, outPath] = process.argv.slice(2);
const prompt = readFileSync('prompts/namer/naturalness.md', 'utf8');
const names = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const input = { surname, sex, birthYear: Number(birthYear), names };
const hash = createHash('sha256').update(prompt + JSON.stringify(input)).digest('hex').slice(0, 12);
const runPath = `private/llm-runs/naturalness-${hash}.json`;

type Rating = { name: string; grade: '상' | '중' | '하'; reason: string };
function validate(out: any): string[] {
  const p: string[] = [];
  if (!out || !Array.isArray(out.ratings)) return ['ratings 배열 없음'];
  const got = new Set<string>();
  for (const r of out.ratings) {
    if (!names.includes(r.name)) p.push(`입력에 없는 이름: ${r.name}`);
    if (!['상', '중', '하'].includes(r.grade)) p.push(`등급 오류: ${r.name} ${r.grade}`);
    if (typeof r.reason !== 'string' || !r.reason.trim()) p.push(`이유 없음: ${r.name}`);
    if (got.has(r.name)) p.push(`중복: ${r.name}`);
    got.add(r.name);
  }
  for (const n of names) if (!got.has(n)) p.push(`빠진 이름: ${n}`);
  return p;
}

let run: any;
if (existsSync(runPath)) run = JSON.parse(readFileSync(runPath, 'utf8'));
else {
  const raw = execFileSync('claude', ['-p', JSON.stringify(input), '--system-prompt', prompt, '--output-format', 'json', '--max-turns', '1'],
    { env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 << 20, timeout: 600_000 }).toString('utf8');
  const res = JSON.parse(raw);
  const text = String(res.result).replace(/^```(?:json)?\s*|\s*```$/g, '');
  const output = JSON.parse(text);
  run = { task: 'naturalness', promptFile: 'prompts/namer/naturalness.md', hash, at: new Date().toISOString(), model: Object.keys(res.modelUsage ?? {}), input, output, problems: validate(output) };
  writeFileSync(runPath, JSON.stringify(run, null, 1));
}
if (run.problems.length) { console.error('검증 실패:', run.problems.slice(0, 10)); process.exit(1); }
const ratings = Object.fromEntries((run.output.ratings as Rating[]).map(r => [r.name, { grade: r.grade, reason: r.reason }]));
writeFileSync(outPath, JSON.stringify(ratings, null, 1));
const c = { 상: 0, 중: 0, 하: 0 } as Record<string, number>;
for (const r of run.output.ratings as Rating[]) c[r.grade]++;
console.log(`${names.length} names rated (run ${hash}, model ${run.model}):`, c);
