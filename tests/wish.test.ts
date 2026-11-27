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
