import type { Element, PipelineResult, Role } from '../types.js';

/** LLM에 보내는 데이터. 생년월일시·원국 간지·가족·피할 이름은 넣지 않는다 (설계 7.8) */
export interface LlmPayload {
  stage: string;
  sets: { id: string; label: string; roles: Record<Element, Role> }[];
  candidates: { id: string; hangul: string; hanja: string; eliminated: boolean; warnings: string[]; scores: { setId: string; eum: number; ja: number; bae: number; total: number }[]; rank?: number; criteriaA?: { allGil: boolean; choseong: string }; meanings: { char: string; meaning: string }[] }[];
}
export function buildPayload(r: PipelineResult): LlmPayload {
  return {
    stage: r.saju.quant.stage,
    sets: r.sets.map(s => ({ id: s.id, label: s.label, roles: s.roles })),
    candidates: r.candidates.map(c => ({
      id: c.id, hangul: c.input.hangul, hanja: c.input.hanja, eliminated: c.check.eliminated,
      warnings: c.check.warnings.map(w => w.code), scores: c.scores, rank: c.rank?.position,
      criteriaA: c.criteriaA ? { allGil: c.criteriaA.allGil, choseong: c.criteriaA.choseong } : undefined,
      meanings: c.meanings ?? [],
    })),
  };
}

const ROLES: Role[] = ['용신', '희신', '길신', '한신', '구신', '기신'];
/** LLM 서술 검증: 숫자는 결과에 있는 값만, 오행-역할 짝은 어느 세트의 역할과 맞아야 함 */
export function validateNarrative(text: string, r: PipelineResult): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  const allowed = new Set<number>();
  const add = (x: unknown) => { if (typeof x === 'number') allowed.add(Math.round(x * 100) / 100); };
  r.candidates.forEach((c, i) => {
    allowed.add(i + 1);
    for (const s of c.scores) [s.eum, s.ja, s.bae, s.total].forEach(add);
    if (c.rank) [c.rank.key, c.rank.mean, c.rank.position].forEach(add);
    if (c.criteriaA) { Object.values(c.criteriaA.sagyeok).forEach(add); [...c.criteriaA.strokes.surname, ...c.criteriaA.strokes.given].forEach(add); }
    Object.values(c.eum ?? {}).forEach(add);
  });
  add(r.saju.quant.support);
  Object.values(r.saju.quant.byElement ?? {}).forEach(add);
  for (const m of text.matchAll(/-?\d+(?:\.\d+)?/g)) {
    const n = Math.round(Number(m[0]) * 100) / 100;
    if (!allowed.has(n)) problems.push(`결과에 없는 숫자: ${m[0]}`);
  }
  const pairs: [Element, Role][] = [];
  for (const m of text.matchAll(/(용신|희신|길신|한신|구신|기신)\s*(?:은|는|이|가|:|인|=)?\s*(木|火|土|金|水)/g)) pairs.push([m[2] as Element, m[1] as Role]);
  for (const m of text.matchAll(/(木|火|土|金|水)\s*(?:은|는|이|가|을|를|이라|가 곧|=)?\s*(용신|희신|길신|한신|구신|기신)/g)) pairs.push([m[1] as Element, m[2] as Role]);
  for (const [e, role] of pairs) if (ROLES.includes(role) && !r.sets.some(s => s.roles[e] === role)) problems.push(`${e}는 어느 해석에서도 ${role}이 아님`);
  return { ok: problems.length === 0, problems };
}
