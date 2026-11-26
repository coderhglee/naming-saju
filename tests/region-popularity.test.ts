import { describe, expect, test } from 'vitest';
import { regionPopularity } from '../src/data/name-ranks.js';

describe('시도별 순위 근거', () => {
  test('이솔(여): 18개 시도에서 30회, 최고 2026년 제주 4위', () => {
    const r = regionPopularity('이솔', 'F')!;
    expect(r.hits).toBe(30);
    expect(r.sidoCount).toBe(18);
    expect(r.best).toEqual({ year: 2026, sido: '제주특별자치도', rank: 4, count: 21 });
    expect(r.years).toEqual([2017, 2026]);
  });
  test('집계가 500건 미만인 시도·연도(행정구역 개편 잔여분)는 근거에서 뺀다', () => {
    const r = regionPopularity('재이', 'F')!;
    expect(r.best?.sido).not.toBe('전라북도(구)');
  });
  test('기록 없는 이름은 hits 0', () => {
    expect(regionPopularity('세인', 'F')!.hits).toBe(0);
  });
  test('지정한 시도의 연도별 순위', () => {
    const r = regionPopularity('이솔', 'F', '서울')!;
    expect(r.home?.sido).toBe('서울특별시');
    expect(Array.isArray(r.home?.ranks)).toBe(true);
  });
});
