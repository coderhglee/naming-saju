import { expect, test } from 'vitest';
import { mergeRuns } from '../src/llm/namer.js';

test('여러 번 심사한 점수를 평균 내고, 평균에 가장 가까운 회차의 이유를 쓴다', () => {
  const m = mergeRuns([
    { 하유: { grade: '상', score: 72, reason: '부드럽다' }, 서린: { grade: '상', score: 86, reason: 'a' } },
    { 하유: { grade: '중', score: 69, reason: '조금 낯설다' }, 서린: { grade: '상', score: 86, reason: 'b' } },
    { 하유: { grade: '상', score: 70, reason: '무난하다' }, 서린: { grade: '상', score: 85, reason: 'c' } },
  ]);
  expect(m['하유']).toMatchObject({ score: 70.3, grade: '상', reason: '무난하다', runs: 3 });
  expect(m['서린'].score).toBe(85.7);
});
test('평균 점수로 등급을 다시 정한다(70 이상 상, 40 이상 중)', () => {
  const m = mergeRuns([{ 하서: { grade: '상', score: 70, reason: 'x' } }, { 하서: { grade: '중', score: 56, reason: 'y' } }]);
  expect(m['하서']).toMatchObject({ score: 63, grade: '중' });
});
test('한 회차에만 있는 이름은 있는 회차만으로 평균', () => {
  const m = mergeRuns([{ 가온: { grade: '상', score: 76, reason: 'x' } }, {}]);
  expect(m['가온']).toMatchObject({ score: 76, runs: 1 });
});
