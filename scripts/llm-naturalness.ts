/*
 * 작명가 LLM 판단 ①: 이름다움 심사 (PoC)
 * usage: tsx scripts/llm-naturalness.ts <names.txt> <surname> <F|M> <birthYear> <out.json> [--model opus|qwen4-max…] [--prompt prompts/namer/x.md] [--tag 반복번호] [--batch 0(한 번에)|40]
 * - 프롬프트: prompts/namer/naturalness.md (세션 맥락 없이 이 파일과 입력 JSON만으로 판단)
 * - 호출: `claude -p` 헤드리스(로그인한 구독 사용, API 키 불필요). 나중에 SDK 호출로 바꿀 자리.
 * - 검증: 입력 이름 집합과 출력 이름 집합이 같아야 하고, 점수는 0~100 정수(또는 상/중/하).
 *   목록 밖 이름·중복·점수 오류 항목은 버리고(기록에 dropped), 빠진 이름만 최대 2번 다시 묻는다.
 * - --batch N: 이름을 N개씩 나눠 묻는다(작은 모델의 누락·중복을 줄임). 0이면 한 번에(기존 기록 키 그대로).
 * - 기록: private/llm-runs/naturalness-<hash>.json (같은 프롬프트·입력이면 다시 부르지 않음)
 * 개인정보: 성·성별·출생 연도만 보낸다.
 */
import { createHash } from 'node:crypto';
import { callLLM, llmCacheSuffix } from '../src/llm/provider.js';
import { firstWrite, loadRun, saveRun, incognito } from '../src/llm/claude-cli.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gradeOf } from '../src/llm/namer.js';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const model = flag('--model', 'opus'), promptFile = flag('--prompt', 'prompts/namer/naturalness.md'), tag = flag('--tag', '');
const batch = Number(flag('--batch', '0'));
const [namesPath, surname, sex, birthYear, outPath] = argv;
const prompt = readFileSync(promptFile, 'utf8');
const names = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
type Rating = { name: string; grade?: '상' | '중' | '하'; score?: number; reason: string };

const okScore = (r: any) => (r.score !== undefined ? Number.isInteger(r.score) && r.score >= 0 && r.score <= 100 : ['상', '중', '하'].includes(r.grade)) && typeof r.reason === 'string' && !!r.reason.trim();
/** 목록 밖·중복·점수 오류 항목을 버리고, 남은 항목과 버린 내용을 돌려준다 */
function sanitize(out: any, part: string[]): { ratings: Rating[]; dropped: string[] } {
  const dropped: string[] = [], got = new Set<string>(), ratings: Rating[] = [];
  for (const r of Array.isArray(out?.ratings) ? out.ratings : []) {
    if (!part.includes(r?.name)) dropped.push(`목록 밖: ${r?.name}`);
    else if (got.has(r.name)) dropped.push(`중복: ${r.name}`);
    else if (!okScore(r)) dropped.push(`점수·이유 오류: ${r.name}`);
    else { got.add(r.name); ratings.push(r); }
  }
  return { ratings, dropped };
}
const missingOf = (ratings: Rating[], part: string[]) => part.filter(n => !ratings.some(r => r.name === n));

const call = (inp: object) => callLLM(prompt, inp, model);
const parts = batch > 0 ? Array.from({ length: Math.ceil(names.length / batch) }, (_, k) => names.slice(k * batch, (k + 1) * batch)) : [names];
const all: Rating[] = [], runIds: string[] = [];
let runModel = '';
for (const part of parts) {
  const input = { surname, sex, birthYear: Number(birthYear), names: part };
  const hash = createHash('sha256').update(prompt + JSON.stringify(input) + model + tag + llmCacheSuffix()).digest('hex').slice(0, 12);
  const runPath = `private/llm-runs/naturalness-${hash}.json`;
  let run: any = loadRun(runPath);
  if (!run) {
    const r = await call(input);
    run = { task: 'naturalness', promptFile, requestedModel: model, tag, hash, at: new Date().toISOString(), model: r.model, input, output: r.output };
    run = firstWrite(runPath, run);
  }
  const s0 = sanitize(run.output, part);
  let ratings = s0.ratings;
  if (s0.dropped.length) run.dropped = s0.dropped;
  // 저장된 기록의 재질의 결과를 먼저 합친다(다시 읽을 때도 같은 결과)
  for (const rp of run.repairs ?? []) for (const x of sanitize({ ratings: rp.ratings ?? [] }, part).ratings) if (!ratings.some(y => y.name === x.name)) ratings.push(x);
  // 빠진 이름만 같은 프롬프트로 다시 물어 합친다(최대 2번, 기록에 남김)
  for (let i = 0; i < 2 && missingOf(ratings, part).length; i++) {
    const missing = missingOf(ratings, part);
    const r = await call({ ...input, names: missing });
    const add = sanitize(r.output, missing).ratings;
    ratings = [...ratings, ...add];
    run.repairs = [...(run.repairs ?? []), { at: new Date().toISOString(), asked: missing, got: add.map(x => x.name), ratings: add }];
  }
  run.problems = missingOf(ratings, part).map(n => `빠진 이름: ${n}`);
  saveRun(runPath, run);
  if (run.problems.length) { console.error('검증 실패:', run.problems.slice(0, 10)); process.exit(1); }
  all.push(...ratings); runIds.push(hash); runModel = String(run.model);
}
const ratings = Object.fromEntries(all.map(r => [r.name, { grade: r.grade ?? gradeOf(r.score!), ...(r.score !== undefined ? { score: r.score } : {}), reason: r.reason, model: runModel }]));
writeFileSync(outPath, JSON.stringify(ratings, null, 1));
const c = { 상: 0, 중: 0, 하: 0 } as Record<string, number>;
for (const r of all) c[r.grade ?? gradeOf(r.score!)]++;
console.log(`${names.length} names rated (run ${runIds.join(',')}, model ${runModel}):`, c);
