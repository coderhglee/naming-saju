/*
 * 품질 검증용 블라인드 심사: 한자 두 글자 뜻을 1~5점으로 매긴다.
 * usage: tsx scripts/llm-judge-hanja.ts <items.json> <out.json> [--model opus] [--batch 60] [--prompt prompts/eval/judge-hanja.md]
 * - items.json: [{id, sex, name, hanja, chars:[{hanja, meaning}]}] (어느 방식 결과인지는 넣지 않는다)
 * - 기록: private/llm-runs/judge-hanja-<hash>.json
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { firstWrite, loadRun, saveRun, incognito } from '../src/llm/claude-cli.js';
import { callLLM, llmCacheSuffix } from '../src/llm/provider.js';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const model = flag('--model', 'opus'), batch = Number(flag('--batch', '60')), promptFile = flag('--prompt', 'prompts/eval/judge-hanja.md');
const [itemsPath, outPath] = argv;
const prompt = readFileSync(promptFile, 'utf8');
const items = JSON.parse(readFileSync(itemsPath, 'utf8')) as { id: string }[];
const out: Record<string, { score: number; reason: string }> = {};
const check = (o: any, ids: string[]) => {
  const p: string[] = []; const got = new Set<string>();
  for (const r of o?.ratings ?? []) {
    if (!ids.includes(r.id)) p.push(`입력에 없는 id: ${r.id}`);
    if (!(Number.isInteger(r.score) && r.score >= 1 && r.score <= 5)) p.push(`점수 오류: ${r.id}`);
    got.add(r.id);
  }
  for (const id of ids) if (!got.has(id)) p.push(`빠진 id: ${id}`);
  return p;
};
for (let i = 0; i < items.length; i += batch) {
  const part = items.slice(i, i + batch), ids = part.map(x => x.id);
  const hash = createHash('sha256').update(prompt + JSON.stringify(part) + model + llmCacheSuffix()).digest('hex').slice(0, 12);
  const runPath = `private/llm-runs/judge-hanja-${hash}.json`;
  let run: any;
  run = loadRun(runPath);
  if (!run) {
    const r = await callLLM(prompt, { items: part }, model);
    run = { task: 'judge-hanja', model: r.model, hash, input: part, output: r.output, problems: check(r.output, ids) };
    run = firstWrite(runPath, run);
  }
  for (let k = 0; k < 2 && run.problems.length && run.problems.every((x: string) => x.startsWith('빠진 id')); k++) {
    const miss = run.problems.map((x: string) => x.replace('빠진 id: ', ''));
    const r = await callLLM(prompt, { items: part.filter(x => miss.includes(x.id)) }, model);
    run.output.ratings.push(...(r.output.ratings ?? []).filter((x: any) => miss.includes(x.id)));
    run.problems = check(run.output, ids);
    saveRun(runPath, run);
  }
  if (run.problems.length) { console.error('검증 실패:', run.problems.slice(0, 10)); process.exit(1); }
  for (const r of run.output.ratings) out[r.id] = { score: r.score, reason: r.reason };
}
writeFileSync(outPath, JSON.stringify(out, null, 1));
console.log(`${items.length}개 심사 완료`);
