import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { namePopularity } from '../src/data/name-ranks.js';
import { sajuWithName, axisGrades, fixSuggestions } from '../src/report/extras.js';
import { renderSimple } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const r = runPipeline({ ...sample, gender: '여', avoid: [{ hangul: '시은', relation: 'peer' }], candidates: [
  { hangul: '세은', hanja: '世銀' }, { hangul: '세은', hanja: '世珢' }, { hangul: '서윤', hanja: '瑞潤' }, { hangul: '서준', hanja: '瑞俊' },
] });
const get = (id: string) => r.candidates.find(c => c.id === id)!;

test('인기도: 상위 20위 이력', () => {
  const p = namePopularity('서아', 'F');
  expect(p.inTop20).toBe(true);
  expect(p.recent.find(x => x.year === 2025)).toMatchObject({ rank: 1, count: 2016 });
  expect(p.recent.map(x => x.year)).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
});
test('인기도: 상위 20위 밖', () => {
  const p = namePopularity('세은', 'F');
  expect(p.inTop20).toBe(false);
  expect(p.recent.every(x => x.rank === null)).toBe(true);
});
test('인기도: 같은 해 두 성별 기록이 없으면 남녀 비율을 내지 않음 (연우: 여 2012, 남 2015~2023)', () => {
  const p = namePopularity('연우', 'F');
  expect(p.inTop20).toBe(true);
  expect(p.genderShare).toBeNull();
});
test('사주 + 이름 기운 개수', () => {
  const s = sajuWithName(get('세은/世銀'), r);
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  expect(sum(s.saju)).toBe(8);
  expect(sum(s.withName)).toBe(10);
  expect(s.withName.金 - s.saju.金).toBe(1); // 銀
});
test('항목별 등급 4개', () => {
  const g = axisGrades(get('세은/世銀'), r);
  expect(g.map(x => x.axis)).toEqual(['소리', '한자', '어울림', '획수(참고)']);
  for (const x of g) expect(['좋음', '보통', '아쉬움', '확인 불가']).toContain(x.grade);
});
test('개선 제안: 한자로 해결되면 문제 없는 같은 이름 조합을 짚음', () => {
  const s = fixSuggestions(get('세은/世珢'), r);
  expect(s.some(x => x.includes('한자만') && x.includes('世銀'))).toBe(true);
});
test('개선 제안: 발음 유사는 소리를 바꿔야 함', () => {
  const s = fixSuggestions(get('세은/世銀'), r);
  expect(s.some(x => x.includes('소리'))).toBe(true);
});
test('리포트에 인기도·기운 보완·등급(개선 제안은 생각해 둔 이름에만)', () => {
  const h = renderSimple(r);
  expect(h).toContain('전국 순위');
  expect(h).toContain('이름을 더하면');
  expect(h).toContain('항목별 평가');
  expect(h).not.toContain('고치려면');
});

test('흔한 이름 제외 설정: 최근 3년 상위 20위 이름은 제외', () => {
  const rr = runPipeline({ ...sample, gender: '여', options: { excludePopular: { recentYears: 3, maxRank: 20 } }, candidates: [
    { hangul: '서아', hanja: '瑞娥' }, { hangul: '세은', hanja: '世銀' } ] });
  const sa = rr.candidates.find(c => c.input.hangul === '서아')!;
  expect(sa.check.eliminated).toBe(true);
  expect(sa.check.reasons.map(x => x.code)).toEqual(['POPULAR_EXCLUDED']);
  expect(rr.candidates.find(c => c.input.hangul === '세은')!.check.eliminated).toBe(false);
});
test('설정이 없으면 흔한 이름도 남김', () => {
  const rr = runPipeline({ ...sample, gender: '여', candidates: [{ hangul: '서아', hanja: '瑞娥' }] });
  expect(rr.candidates[0].check.eliminated).toBe(false);
});
test('제외 설정 범위 검사: 20위 초과는 입력 오류', () => {
  expect(() => runPipeline({ ...sample, gender: '여', options: { excludePopular: { recentYears: 3, maxRank: 50 } }, candidates: [] })).toThrow(/20/);
});
test('리포트에서 흔한 이름 제외는 법적 탈락과 구분', () => {
  const rr = runPipeline({ ...sample, gender: '여', options: { excludePopular: { recentYears: 3, maxRank: 20 } }, candidates: [{ hangul: '서아', hanja: '瑞娥' }, { hangul: '세은', hanja: '世銀' }] });
  expect(renderSimple(rr, { showAll: true })).toContain('설정으로 뺀 이름');
});
