/*
 * 작명가 LLM 판단 ③: 이름마다 앞뒤 한자 뜻이 이어지는 짝 고르기
 * usage: tsx scripts/llm-hanja-pairs.ts <신청서.json> <names.txt> <out-candidates.json> [--model opus] [--batch 40] [--runs 3] [--prompt prompts/namer/hanja-pairs.md] [--tag 반복번호]
 * - 로직: 음절마다 쓸 수 있는 한자 전부(인명용·KS X 1001·뜻 경고/흉자 아님·자원오행 있음)를 훈음과 함께 준다.
 *   사주 적합도는 보내지 않고 한자 순서도 코드값 순으로 둔다(1순위는 뜻, 2순위 수리·사주는 채점 단계가 정한다).
 * - LLM: 이름마다 짝 1~5개와 합친 뜻·이유. 검증: 목록 밖 한자, 글자 수, 쌍 수, 반복, 빠진 이름.
 *   잘못된 짝은 버리고(기록에 dropped), 짝이 없어진 이름과 빠진 이름만 최대 2번 다시 묻는다.
 * - 원하는 뜻(wish)이 있으면 짝마다 맞음 점수(1~5)를 받고, 4점 이상 짝이 있는 이름은 그 짝만 남긴다.
 * - runs번 고르고 합친다(합집합, 여러 번 나온 짝 먼저). 실행마다 고르는 짝이 달라 순위가 흔들리는 것을 줄인다.
 * - 기록: private/llm-runs/hanja-pairs-<hash>.json (묶음마다, 같은 프롬프트·입력이면 다시 부르지 않음)
 * 개인정보: 성별, 한글 이름 후보, 한자 목록, 신청서의 원하는 이름 뜻(wish, 있을 때)만 보낸다.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runPipeline, sexOf } from '../src/pipeline.js';
import { offerHanja } from '../src/data/hanja-offer.js';
import { meaningOf } from '../src/name/meaning.js';
import { dropInvalidPairs, filterByWish, mergePairRuns, pairsToCandidates, validateHanjaPairs, type HanjaPairsOutput } from '../src/llm/hanja.js';
import { firstWrite, loadRun, saveRun, incognito } from '../src/llm/claude-cli.js';
import { callLLM, llmCacheSuffix } from '../src/llm/provider.js';
import type { NamingInput } from '../src/types.js';

const argv = process.argv.slice(2);
const flag = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const model = flag('--model', 'opus'), batch = Number(flag('--batch', '40')), promptFile = flag('--prompt', 'prompts/namer/hanja-pairs.md'), tag = flag('--tag', ''), nRuns = Number(flag('--runs', '3'));
const [inPath, namesPath, outPath] = argv;
const prompt = readFileSync(promptFile, 'utf8');
const nInput = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
const sets = runPipeline({ ...nInput, candidates: [] }).sets;
const sex = sexOf(nInput.gender);
const allNames = readFileSync(namesPath, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
const optCache = new Map<string, { hanja: string; meaning: string }[]>();
const dolim = nInput.dolim;
const opts = (s: string) => {
  // 돌림자 음절은 돌림자 한자 하나로 고정한다(뜻 경고·적합도와 관계없이 가족이 정한 글자)
  if (dolim && s === dolim.hangul) return [{ hanja: dolim.hanja, meaning: meaningOf(dolim.hanja) }];
  if (!optCache.has(s)) optCache.set(s, offerHanja(s, sets, Infinity).map(o => ({ hanja: o.hanja, meaning: o.meaning }))
    .sort((a, b) => a.hanja.codePointAt(0)! - b.hanja.codePointAt(0)!));
  return optCache.get(s)!;
};
const names = allNames.filter(n => [...n].every(s => opts(s).length));
const dropped = allNames.filter(n => !names.includes(n));
if (dropped.length) console.error(`쓸 한자가 없는 음절이 있어 뺀 이름: ${dropped.join(' ')}`);
if (!incognito()) mkdirSync('private/llm-runs', { recursive: true });

const runs: string[] = [];
const outs: HanjaPairsOutput[] = [];
for (let rr = 0; rr < nRuns; rr++) {
  const rtag = rr ? `${tag}r${rr + 1}` : tag;
  const out: HanjaPairsOutput = { names: [] };
  for (let i = 0; i < names.length; i += batch) {
    const part = names.slice(i, i + batch);
    const syls = [...new Set(part.flatMap(n => [...n]))].sort();
    const input = { sex, names: part, hanja: Object.fromEntries(syls.map(s => [s, opts(s)])), ...(nInput.wish?.trim() ? { wish: nInput.wish.trim() } : {}) };
    const offered = Object.fromEntries(syls.map(s => [s, opts(s).map(o => o.hanja)]));
    const hash = createHash('sha256').update(prompt + JSON.stringify(input) + model + rtag + llmCacheSuffix()).digest('hex').slice(0, 12);
    const runPath = `private/llm-runs/hanja-pairs-${hash}.json`;
    let run: any;
    run = loadRun(runPath);
    if (!run) {
      const r = await callLLM(prompt, input, model);
      run = { task: 'hanja-pairs', promptFile, requestedModel: model, tag: rtag, hash, at: new Date().toISOString(), model: r.model, input, output: r.output, problems: validateHanjaPairs(r.output, part, offered, { wish: !!input.wish }) };
      run = firstWrite(runPath, run);
    }
    // 잘못된 짝(목록 밖 한자 등)만 버린다. 짝이 다 버려진 이름은 아래에서 빠진 이름으로 다시 묻는다.
    if (run.problems.length && !run.problems.every((x: string) => x.startsWith('빠진 이름'))) {
      const d = dropInvalidPairs(run.output, part, offered, { wish: !!input.wish });
      run.output = d.out;
      run.dropped = [...(run.dropped ?? []), ...d.dropped];
      run.problems = validateHanjaPairs(run.output, part, offered, { wish: !!input.wish });
      saveRun(runPath, run);
      if (d.dropped.length) console.error(`버린 짝(run ${hash}): ${d.dropped.join(', ')}`);
    }
    for (let k = 0; k < 2 && run.problems.length && run.problems.every((x: string) => x.startsWith('빠진 이름')); k++) {
      const missing = run.problems.map((x: string) => x.replace('빠진 이름: ', ''));
      const r = await callLLM(prompt, { ...input, names: missing }, model);
      // 다시 받은 짝도 같은 검증으로 걸러 잘못된 짝은 버린다
      const d2 = dropInvalidPairs({ names: (r.output.names ?? []).filter((x: any) => missing.includes(x.name)) }, missing, offered, { wish: !!input.wish });
      const add = d2.out.names;
      run.output.names.push(...add);
      if (d2.dropped.length) { run.dropped = [...(run.dropped ?? []), ...d2.dropped]; console.error(`버린 짝(재질의, run ${hash}): ${d2.dropped.join(', ')}`); }
      run.repairs = [...(run.repairs ?? []), { at: new Date().toISOString(), asked: missing, got: add.map((x: any) => x.name) }];
      run.problems = validateHanjaPairs(run.output, part, offered, { wish: !!input.wish });
      saveRun(runPath, run);
    }
    if (run.problems.length) { console.error(`검증 실패(run ${hash}):`, run.problems.slice(0, 10)); process.exit(1); }
    out.names.push(...run.output.names);
    runs.push(`${hash}(${run.model})`);
  }
  outs.push(out);
}
// 원하는 뜻이 있으면 잘 맞는 짝(4점 이상)이 있는 이름은 그 짝들 안에서만 사주·수리로 고른다
const merged = mergePairRuns(outs);
const out = nInput.wish?.trim() ? filterByWish(merged) : merged;
const cands = pairsToCandidates(out);
writeFileSync(outPath, JSON.stringify(cands, null, 1));
console.log(`${names.length}개 이름 → 한자 짝 ${cands.length}개 (${nRuns}회 합침, runs ${runs.join(', ')})`);
