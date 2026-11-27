import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const base: NamingInput = { ...sample, surname: { hangul: '이', hanja: '李' }, gender: '여', avoid: [], parents: [],
  candidates: [{ hangul: '수유', hanja: '洙琉' }, { hangul: '서린', hanja: '瑞璘' }, { hangul: '아슬', hanja: '娥瑟' }],
  namerGrades: { 수유: { grade: '중', reason: '단어로 들린다' }, 서린: { grade: '상', reason: '부르기 편하다' }, 아슬: { grade: '하', reason: '아슬아슬이 떠오른다' } } };
const order = (r: ReturnType<typeof runPipeline>) => r.candidates.filter(c => c.rank).map(c => c.input.hangul);
const reasons = (r: ReturnType<typeof runPipeline>, h: string) => r.candidates.find(c => c.input.hangul === h)!.check.reasons;

describe('작명가 등급', () => {
  test('옵션이 없으면 순위에 영향 없음', () => {
    const r = runPipeline(base);
    expect(order(r)).toEqual(['수유', '아슬', '서린']);
  });
  test("filter: '하'는 이유와 함께 제외, 순서는 그대로", () => {
    const r = runPipeline({ ...base, options: { namer: { mode: 'filter' } } });
    expect(reasons(r, '아슬').map(x => x.code)).toEqual(['NAMER_LOW']);
    expect(reasons(r, '아슬')[0].message).toContain('아슬아슬이 떠오른다');
    expect(order(r)).toEqual(['수유', '서린']);
  });
  test("bonus: '하' 제외 + '상'에 가산점을 더해 다시 정렬", () => {
    const r = runPipeline({ ...base, options: { namer: { mode: 'bonus', bonus: { 상: 100, 중: 0 } } } });
    expect(order(r)).toEqual(['서린', '수유']);
    expect(r.candidates.find(c => c.input.hangul === '서린')!.rank!.bonus).toBe(100);
  });
  test('등급이 없는 이름은 제외하지 않고 경고', () => {
    const r = runPipeline({ ...base, namerGrades: {}, options: { namer: { mode: 'filter' } } });
    expect(order(r)).toHaveLength(3);
    expect(r.candidates[0].check.warnings.some(w => w.code === 'NAMER_UNRATED')).toBe(true);
  });
  test('리포트에 작명가 의견을 AI 판단으로 표시', () => {
    const html = renderSimple(runPipeline({ ...base, options: { namer: { mode: 'bonus', bonus: { 상: 10, 중: 0 } } } }));
    expect(html).toContain('작명가 의견');
    expect(html).toContain('부르기 편하다');
    expect(html).toContain('AI 판단');
  });
});

describe('작명가 점수 혼합(blend)', () => {
  const scored: NamingInput = { ...base, namerGrades: {
    수유: { grade: '중', score: 45, reason: '단어로 들린다' }, 서린: { grade: '상', score: 90, reason: '부르기 편하다' }, 아슬: { grade: '하', score: 20, reason: '아슬아슬이 떠오른다' } } };
  test('minScore 미만은 제외', () => {
    const r = runPipeline({ ...scored, options: { namer: { mode: 'blend', weight: 0, minScore: 40 } } });
    expect(reasons(r, '아슬').map(x => x.code)).toEqual(['NAMER_LOW']);
    expect(order(r)).toEqual(['수유', '서린']);
  });
  test('weight 1이면 작명가 점수 순, 순위 점수(mean)는 작명가 점수와 같다', () => {
    const r = runPipeline({ ...scored, options: { namer: { mode: 'blend', weight: 1, minScore: 0 } } });
    expect(order(r)).toEqual(['서린', '수유', '아슬']);
    expect(r.candidates.find(c => c.input.hangul === '서린')!.rank!.mean).toBeCloseTo(90, 1);
  });
  test('weight w면 순위 점수 = (1-w)·사주 점수 + w·작명가 점수', () => {
    const r0 = runPipeline({ ...scored, options: { namer: { mode: 'blend', weight: 0, minScore: 0 } } });
    const r = runPipeline({ ...scored, options: { namer: { mode: 'blend', weight: 0.4, minScore: 0 } } });
    const m0 = r0.candidates.find(c => c.input.hangul === '수유')!.rank!.mean;
    expect(r.candidates.find(c => c.input.hangul === '수유')!.rank!.mean).toBeCloseTo(0.6 * m0 + 0.4 * 45, 1);
  });
  test('점수가 없는 등급만 있으면 등급별 대표 점수(상 80, 중 55, 하 25)를 쓴다', () => {
    const r = runPipeline({ ...base, options: { namer: { mode: 'blend', weight: 1, minScore: 0 } } });
    expect(r.candidates.find(c => c.input.hangul === '서린')!.rank!.mean).toBeCloseTo(80, 1);
  });
});

describe('기준선 근처 감점(softMin)', () => {
  const g = (s: number) => ({ grade: '상' as const, score: s, reason: 'r' });
  const inp = { ...base, namerGrades: { 수유: g(60), 서린: g(70), 아슬: g(80) } };
  const blend = (extra = {}) => runPipeline({ ...inp, options: { namer: { mode: 'blend' as const, weight: 0.6, minScore: 65, ...extra } } });
  test('minScore(65) 미만만 제외, softMin(72) 미만은 1점 모자랄 때마다 softPenalty(1)점 감점', () => {
    const off = blend(), on = blend({ softMin: 72, softPenalty: 1 });
    expect(reasons(on, '수유')[0].code).toBe('NAMER_LOW');
    const m = (r: typeof on, h: string) => r.candidates.find(c => c.input.hangul === h)!.rank!;
    expect(m(on, '서린').mean).toBeCloseTo(m(off, '서린').mean - 2, 5);
    expect(m(on, '아슬').mean).toBe(m(off, '아슬').mean);
    expect(m(on, '서린').namerAdjust).toBe(-2);
  });
});
