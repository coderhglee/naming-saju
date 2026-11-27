import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline, validateInput } from '../src/pipeline.js';
import { renderSimple } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;

test('원하는 이름 뜻·스타일은 200자까지', () => {
  expect(() => validateInput({ ...sample, wish: '지혜롭고 따뜻한 사람' })).not.toThrow();
  expect(() => validateInput({ ...sample, wish: '가'.repeat(201) })).toThrow(/원하는 이름 뜻/);
});
test('리포트 머리에 원하는 뜻을 보여 준다(입력한 경우만)', () => {
  expect(renderSimple(runPipeline({ ...sample, wish: '지혜롭고 따뜻한 사람' }))).toContain('원하는 이름 뜻: 지혜롭고 따뜻한 사람');
  expect(renderSimple(runPipeline(sample))).not.toContain('원하는 이름 뜻');
});
test('작명가 의견 줄에 원하는 뜻 맞음 점수를 함께 보여 준다', () => {
  const h = renderSimple(runPipeline({ ...sample, wish: '지혜', candidates: [{ hangul: '서준', hanja: '瑞俊', hanjaNote: { meaning: '상서롭고 뛰어난 사람', reason: '이유', wishFit: 4.5 } }] }));
  expect(h).toContain('원하는 뜻과 맞음 4.5/5');
});

const note = (f: number) => ({ meaning: 'm', reason: 'r', wishFit: f });
const wc = [{ hangul: '서준', hanja: '瑞俊', hanjaNote: note(2) }, { hangul: '세은', hanja: '世銀', hanjaNote: note(5) }];
test('원하는 뜻 맞음 4점 미만이면 1점 모자랄 때마다 순위 점수 8점 감점(4 이상은 그대로)', () => {
  const off = runPipeline({ ...sample, candidates: wc });
  const on = runPipeline({ ...sample, wish: '지혜', candidates: wc });
  const m = (r: typeof on, id: string) => r.candidates.find(c => c.id === id)!.rank!;
  expect(m(on, '서준/瑞俊').wishAdjust).toBe(-16);
  expect(m(on, '서준/瑞俊').mean).toBeCloseTo(m(off, '서준/瑞俊').mean - 16, 5);
  expect(m(on, '세은/世銀').wishAdjust).toBeUndefined();
  expect(m(on, '세은/世銀').mean).toBe(m(off, '세은/世銀').mean);
});
test('감점 폭은 options.wishPenalty로 바꾼다(0이면 끔)', () => {
  const r = runPipeline({ ...sample, wish: '지혜', options: { wishPenalty: 0 }, candidates: wc });
  expect(r.candidates.find(c => c.id === '서준/瑞俊')!.rank!.wishAdjust).toBeUndefined();
});
test('리포트에는 원하는 뜻 맞음 점수만 적는다(감점 계산은 싣지 않음)', () => {
  const h = renderSimple(runPipeline({ ...sample, wish: '지혜', candidates: wc }));
  expect(h).toContain('원하는 뜻과 맞음 2/5');
  expect(h).not.toContain('순위 -6');
});
