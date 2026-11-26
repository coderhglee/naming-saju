import type { CandidateResult, NamingInput, Note, PipelineResult } from './types.js';
import { computePillars, toStrings } from './saju/pillars.js';
import { deriveYongsin } from './saju/yongsin.js';
import { detectHapChung } from './saju/hapchung.js';
import { loadInmyeong } from './data/load.js';
import { checkCandidate } from './name/checks.js';
import { pronounce } from './name/pronounce.js';
import { jawonOf } from './name/jawon.js';
import { eumScore, DEFAULT_EUM } from './name/eumohaeng.js';
import { criteriaA, dolimFeasible, wonhoek } from './name/strokes.js';
import { syllables } from './name/hangul.js';
import { rank, scoreB } from './name/score.js';
import { validateNarrative } from './llm/boundary.js';
import { meaningOf } from './name/meaning.js';

export function stableStringify(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x), 2);
}

export function validateInput(input: NamingInput): void {
  const sh = syllables(input.surname.hangul), sj = [...input.surname.hanja];
  if (!sh.length || sh.length !== [...input.surname.hangul].length || sh.length !== sj.length)
    throw new Error(`입력 오류: 성 한글('${input.surname.hangul}')과 성 한자('${input.surname.hanja}')의 글자 수가 같아야 함`);
}

export function runPipeline(input: NamingInput): PipelineResult {
  validateInput(input);
  const pr = computePillars(input.birth);
  const y = deriveYongsin(pr.pillars);
  const hapchung = detectHapChung(pr.pillars);
  const notes: Note[] = [...pr.notes, ...y.notes];
  const urgent = y.quant.stage === '신약' || y.quant.stage === '신강' || y.johu.satisfied === false;
  const goodBranches = y.johu.satisfied === false ? y.johu.goodBranches : [];
  const inmyeong = loadInmyeong();
  const sur = [...input.surname.hanja];
  const eumOpt = input.options?.eum ?? DEFAULT_EUM;

  const missing = sur.filter(h => wonhoek(h) === null);
  if (missing.length) notes.push({ code: 'SURNAME_STROKES_UNKNOWN', message: `성 한자 ${missing.join('')}의 획수 정보가 없어 기준 A를 계산하지 못함`, source: 'Unihan' });
  if (input.dolim && !dolimFeasible(sur, input.dolim)) notes.push({ code: 'DOLIM_81_INFEASIBLE', message: '성과 돌림자 획수로는 4격이 모두 길수인 조합이 없음 (기준 A 참고)', source: '81수리 계산 점검 (이재승 2024 p.1130 항렬자 흉수 비판)' });

  const cands: CandidateResult[] = input.candidates.map(ci => {
    const id = `${ci.hangul}/${ci.hanja}`;
    const check = checkCandidate(ci, { surname: input.surname, dolim: input.dolim, avoid: input.avoid, inmyeong });
    const full = input.surname.hangul + ci.hangul;
    const given = [...ci.hanja];
    const jawon = given.map(jawonOf);
    const scores = check.eliminated ? [] : y.sets.map(s => scoreB(full, sur, given, s, { urgent, goodBranches, eum: eumOpt }));
    const meanings = given.map(ch => ({ char: ch, meaning: meaningOf(ch) }));
    return { id, input: ci, check, pronunciation: pronounce(full), jawon, meanings, eum: eumScore(full, eumOpt), criteriaA: check.eliminated ? null : criteriaA(sur, given, full), scores };
  });
  rank(cands.filter(c => c.scores.length).map(c => ({ id: c.id, scores: c.scores, warnCount: c.check.warnings.length + c.jawon.filter(j => j.weight < 0.4).length }))).forEach((r, i) => {
    const c = cands.find(x => x.id === r.id)!;
    c.rank = { position: i + 1, key: r.key, mean: r.mean, followsSet: r.followsSet };
  });
  cands.sort((a, b) => (a.rank?.position ?? 1e9) - (b.rank?.position ?? 1e9) || (a.id < b.id ? -1 : 1));
  const result: PipelineResult = {
    input,
    saju: { pillars: toStrings(pr.pillars), correctedTime: pr.correctedTime, quant: y.quant, johu: y.johu, naegyeok: y.naegyeok, hapchung, notes: pr.notes },
    sets: y.sets, candidates: cands, notes,
  };
  for (const n of input.narratives ?? []) {
    const c = cands.find(x => x.id === n.candidateId);
    const v = validateNarrative(n.text, result);
    if (c && v.ok) c.narrative = n.text;
    else notes.push({ code: 'NARRATIVE_REJECTED', message: `${n.candidateId} 서술 폐기: ${c ? v.problems.join('; ') : '후보 없음'}` });
  }
  for (const n of input.meaningNotes ?? []) {
    const c = cands.find(x => x.id === n.candidateId);
    const v = validateNarrative(n.text, result);
    if (c && v.ok) c.meaningNote = n.text;
    else notes.push({ code: 'MEANING_NOTE_REJECTED', message: `${n.candidateId} 뜻 풀이 폐기: ${c ? v.problems.join('; ') : '후보 없음'}` });
  }
  return result;
}
