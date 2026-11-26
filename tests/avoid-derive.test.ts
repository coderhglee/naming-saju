import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline, effectiveAvoid } from '../src/pipeline.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const base: NamingInput = { ...sample, surname: { hangul: '이', hanja: '李' }, gender: '여', avoid: [], parents: ['이동균(李東均)', '정혜미(惠美)'], elders: ['최순자'],
  candidates: [{ hangul: '혜린', hanja: '慧璘' }, { hangul: '서균', hanja: '瑞均' }, { hangul: '서린', hanja: '瑞璘' }] };
const warn = (r: ReturnType<typeof runPipeline>, h: string) => r.candidates.find(c => c.input.hangul === h)!.check.warnings.filter(w => w.code === 'ELDER_OVERLAP');

test('부모·웃어른 칸을 웃어른 피할 이름으로 바꾼다', () => {
  expect(effectiveAvoid(base)).toEqual([
    { hangul: '이동균', hanja: '李東均', relation: 'elder' },
    { hangul: '정혜미', hanja: '惠美', relation: 'elder' },
    { hangul: '최순자', relation: 'elder' },
  ]);
});
test('avoid에 같은 이름이 이미 있으면 중복하지 않는다', () => {
  expect(effectiveAvoid({ ...base, avoid: [{ hangul: '이동균', hanja: '李東均', relation: 'elder' }] })).toHaveLength(3);
});
test('어머니 이름 글자(혜), 아버지 한자(均)와 겹치면 경고', () => {
  const r = runPipeline(base);
  expect(warn(r, '혜린')).toHaveLength(1);
  expect(warn(r, '서균')).toHaveLength(1);
  expect(warn(r, '서린')).toHaveLength(0);
});
test('형식이 틀리면 입력 오류', () => {
  expect(() => runPipeline({ ...base, parents: ['이동균 李東均'] })).toThrow(/입력 오류/);
});
