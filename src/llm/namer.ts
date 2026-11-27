import type { NamerGrade } from '../types.js';

/** 점수 → 등급: 70 이상 상, 40~69 중, 40 미만 하 */
export const gradeOf = (s: number): NamerGrade['grade'] => (s >= 70 ? '상' : s >= 40 ? '중' : '하');
const REP = { 상: 80, 중: 55, 하: 25 } as const;

/** 같은 프롬프트로 여러 번 심사한 결과를 합친다: 점수는 평균(소수 1자리), 이유는 평균에 가장 가까운 회차의 것 */
export function mergeRuns(runs: Record<string, NamerGrade>[]): Record<string, NamerGrade> {
  const out: Record<string, NamerGrade> = {};
  const names = [...new Set(runs.flatMap(r => Object.keys(r)))];
  for (const n of names) {
    const hits = runs.map(r => r[n]).filter((x): x is NamerGrade => !!x);
    const sc = (x: NamerGrade) => x.score ?? REP[x.grade];
    const avg = Math.round(hits.reduce((a, x) => a + sc(x), 0) / hits.length * 10) / 10;
    const near = hits.reduce((a, x) => (Math.abs(sc(x) - avg) < Math.abs(sc(a) - avg) ? x : a));
    out[n] = { grade: gradeOf(avg), score: avg, reason: near.reason, runs: hits.length, ...(near.model ? { model: near.model } : {}) };
  }
  return out;
}
