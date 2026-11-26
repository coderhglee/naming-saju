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
  test('리포트에 작명가 평가를 AI 판단으로 표시', () => {
    const html = renderSimple(runPipeline({ ...base, options: { namer: { mode: 'bonus', bonus: { 상: 10, 중: 0 } } } }));
    expect(html).toContain('작명가 평가');
    expect(html).toContain('부르기 편하다');
    expect(html).toContain('AI 판단');
  });
});
