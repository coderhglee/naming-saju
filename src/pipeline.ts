import type { CandidateResult, NamingInput, Note, PipelineResult } from './types.js';
import type { AvoidName } from './name/checks.js';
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
import { isPopular, namePopularity, regionPopularity, statYears, type Sex } from './data/name-ranks.js';
import { rank, scoreB } from './name/score.js';
import { validateNarrative } from './llm/boundary.js';
import { meaningOf } from './name/meaning.js';
import { wordCheck } from './name/dict.js';

export function stableStringify(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x), 2);
}

export const sexOf = (g?: string): Sex | null => (!g ? null : /^(여|여자|여아|F|female)$/i.test(g) ? 'F' : /^(남|남자|남아|M|male)$/i.test(g) ? 'M' : null);

const PERSON = /^([가-힣]+)(?:\(([^)]+)\))?$/;
/** 신청서의 부모·웃어른 칸("한글(한자)", 한자 생략 가능)을 웃어른 피할 이름으로 바꿔 avoid에 더한다 */
export function effectiveAvoid(input: NamingInput): AvoidName[] {
  const out = [...input.avoid];
  for (const s of [...(input.parents ?? []), ...(input.elders ?? [])]) {
    const m = s.trim().match(PERSON);
    if (!m) throw new Error(`입력 오류: 부모·웃어른 이름은 '한글(한자)' 또는 '한글' 형식이어야 함: '${s}'`);
    if (out.some(a => a.hangul === m[1])) continue;
    out.push(m[2] ? { hangul: m[1], hanja: m[2], relation: 'elder' } : { hangul: m[1], relation: 'elder' });
  }
  return out;
}

/** 작명가 점수. 등급만 있으면 대표 점수(상 80, 중 55, 하 25) */
export const namerScore = (n: { grade: '상' | '중' | '하'; score?: number }) => n.score ?? { 상: 80, 중: 55, 하: 25 }[n.grade];

export function validateInput(input: NamingInput): void {
  effectiveAvoid(input);
  if (input.wish !== undefined && (typeof input.wish !== 'string' || [...input.wish].length > 200)) throw new Error('입력 오류: 원하는 이름 뜻(wish)은 200자 이내 문장이어야 함');
  const ex = input.options?.excludePopular;
  if (ex && (ex.maxRank < 1 || ex.maxRank > 20 || ex.recentYears < 1 || ex.recentYears > statYears().length))
    throw new Error(`입력 오류: excludePopular.maxRank는 1~20(통계가 상위 20개만 공개), recentYears는 1~${statYears().length}이어야 함`);
  if (ex && !sexOf(input.gender)) throw new Error('입력 오류: 흔한 이름 제외 설정을 쓰려면 성별(남/여)이 필요함');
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
  const avoid = effectiveAvoid(input);
  const sur = [...input.surname.hanja];
  const eumOpt = input.options?.eum ?? DEFAULT_EUM;

  const missing = sur.filter(h => wonhoek(h) === null);
  if (missing.length) notes.push({ code: 'SURNAME_STROKES_UNKNOWN', message: `성 한자 ${missing.join('')}의 획수 정보가 없어 기준 A를 계산하지 못함`, source: 'Unihan' });
  if (input.dolim && !dolimFeasible(sur, input.dolim)) notes.push({ code: 'DOLIM_81_INFEASIBLE', message: '성과 돌림자 획수로는 4격이 모두 길수인 조합이 없음 (기준 A 참고)', source: '81수리 계산 점검 (이재승 2024 p.1130 항렬자 흉수 비판)' });

  const cands: CandidateResult[] = input.candidates.map(ci => {
    const id = `${ci.hangul}/${ci.hanja}`;
    const check = checkCandidate(ci, { surname: input.surname, dolim: input.dolim, avoid, inmyeong });
    const full = input.surname.hangul + ci.hangul;
    const given = [...ci.hanja];
    const jawon = given.map(jawonOf);
    const meanings = given.map(ch => ({ char: ch, meaning: meaningOf(ch) }));
    const sex = sexOf(input.gender);
    const popularity = sex ? { ...namePopularity(ci.hangul, sex), region: regionPopularity(ci.hangul, sex, input.region) } : undefined;
    // 사용자 설정에 따른 제외. 생각해 둔 이름(mine)은 부모가 직접 고른 이름이라 빼지 않고 경고로 남긴다.
    const exclude = (n: { code: string; message: string; source?: string }, kept: string) => {
      if (ci.mine) check.warnings.push({ code: 'MINE_KEPT', message: `생각해 둔 이름이라 남김 — ${kept}`, ...(n.source ? { source: n.source } : {}) });
      else { check.eliminated = true; check.reasons.push(n); }
    };
    const ex = input.options?.excludePopular;
    if (ex && sex && !check.eliminated) {
      const hit = isPopular(ci.hangul, sex, ex.recentYears, ex.maxRank);
      if (hit.popular) exclude({ code: 'POPULAR_EXCLUDED', message: `최근 ${ex.recentYears}년 안에 상위 ${ex.maxRank}위에 든 흔한 이름이라 제외함(${hit.hit!.year}년 ${hit.hit!.rank}위)`, source: '대법원 상위 출생신고 이름 현황, 사용자 설정' },
        `최근 ${ex.recentYears}년 안에 상위 ${ex.maxRank}위에 든 흔한 이름(${hit.hit!.year}년 ${hit.hit!.rank}위)`);
    }
    if (!check.eliminated && input.options?.excludeNames?.includes(ci.hangul)) {
      check.eliminated = true; check.reasons.push({ code: 'USER_EXCLUDED', message: '빼기로 한 이름(사용자 설정)', source: '사용자 설정' });
    }
    if (!check.eliminated && input.options?.excludeSimilar) {
      const sim = check.warnings.filter(w => w.code === 'PEER_SIMILAR');
      const simNames = sim.map(w => w.message.match(/'([^']+)'/)?.[1]).join(', ');
      if (sim.length) exclude({ code: 'SIMILAR_EXCLUDED', message: `피할 이름과 발음이 비슷해 제외함: ${simNames}`, source: '사용자 설정' }, `피할 이름(${simNames})과 발음이 비슷함`);
    }
    if (!check.eliminated) {
      const wc = wordCheck(ci.hangul, full);
      check.warnings.push(...wc.warnings.filter(w => w.code !== 'DICT_UNCHECKED' || input.options?.excludeWords));
      if (wc.exclude && input.options?.excludeWords) exclude({ code: 'WORD_EXCLUDED', message: wc.exclude, source: wc.warnings[0].source }, wc.exclude);
    }
    const namer = input.namerGrades?.[ci.hangul];
    const nOpt = input.options?.namer;
    if (!check.eliminated && nOpt) {
      if (!namer) check.warnings.push({ code: 'NAMER_UNRATED', message: `'${ci.hangul}'는 작명가 등급이 없음` });
      else if (nOpt.mode === 'blend' ? namerScore(namer) < nOpt.minScore : namer.grade === '하')
        exclude({ code: 'NAMER_LOW', message: `작명가 평가 ${nOpt.mode === 'blend' ? `${namerScore(namer)}점(기준 ${nOpt.minScore}점 미만)` : "'하'"}: ${namer.reason}`, source: 'AI 판단 (prompts/namer)' },
          `작명가 평가가 기준보다 낮음(${namerScore(namer)}점)`);
    }
    const scores = check.eliminated ? [] : y.sets.map(s => scoreB(full, sur, given, s, { urgent, goodBranches, eum: eumOpt }));
    return { id, input: ci, check, ...(namer ? { namer } : {}), pronunciation: pronounce(full), jawon, meanings, popularity, eum: eumScore(full, eumOpt), criteriaA: check.eliminated ? null : criteriaA(sur, given, full), scores };
  });
  const no = input.options?.namer;
  const bonusOf = (c: CandidateResult) => {
    if (!no || !c.namer) return 0;
    if (no.mode === 'bonus' && c.namer.grade !== '하') return (no.bonus ?? { 상: 10, 중: 0 })[c.namer.grade];
    return 0;
  };
  // 원하는 뜻이 있을 때: 작명가가 매긴 맞음 점수가 4점 미만이면 1점 모자랄 때마다 wishPenalty(기본 8)점 감점
  const wishPenalty = input.options?.wishPenalty ?? 8;
  // 작명가 점수가 softMin 미만(minScore 이상)이면 제외 대신 1점당 softPenalty 감점
  const namerAdjustOf = (c: CandidateResult) => {
    if (no?.mode !== 'blend' || no.softMin === undefined || !c.namer) return 0;
    const sc = namerScore(c.namer);
    return sc < no.softMin ? -Math.round((no.softMin - sc) * (no.softPenalty ?? 1) * 10) / 10 : 0;
  };
  const wishAdjustOf = (c: CandidateResult) => {
    const f = c.input.hanjaNote?.wishFit;
    if (!input.wish?.trim() || f === undefined || f >= 4 || !wishPenalty) return 0;
    return -Math.round((4 - f) * wishPenalty * 10) / 10;
  };
  rank(cands.filter(c => c.scores.length).map(c => ({ id: c.id, scores: c.scores, warnCount: c.check.warnings.length + c.jawon.filter(j => j.weight < 0.4).length, bonus: bonusOf(c) + wishAdjustOf(c) + namerAdjustOf(c), ...(no?.mode === 'blend' && c.namer ? { blend: { weight: no.weight, score: namerScore(c.namer) } } : {}) }))).forEach((r, i) => {
    const c = cands.find(x => x.id === r.id)!;
    c.rank = { position: i + 1, key: r.key, mean: r.mean, followsSet: r.followsSet, ...(bonusOf(c) ? { bonus: bonusOf(c) } : {}), ...(wishAdjustOf(c) ? { wishAdjust: wishAdjustOf(c) } : {}), ...(namerAdjustOf(c) ? { namerAdjust: namerAdjustOf(c) } : {}) };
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
