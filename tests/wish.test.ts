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
test('두 글자 뜻 줄에 원하는 뜻 맞음 점수를 함께 보여 준다', () => {
  const h = renderSimple(runPipeline({ ...sample, wish: '지혜', candidates: [{ hangul: '서준', hanja: '瑞俊', hanjaNote: { meaning: '상서롭고 뛰어난 사람', reason: '이유', wishFit: 4.5 } }] }));
  expect(h).toContain('원하는 뜻과 맞음 4.5/5');
});
