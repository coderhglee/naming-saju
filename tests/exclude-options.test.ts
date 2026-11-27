import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const base: NamingInput = { ...sample, gender: '여', avoid: [{ hangul: '시은', relation: 'peer' }], candidates: [
  { hangul: '세은', hanja: '世銀' }, { hangul: '세인', hanja: '世璘' }, { hangul: '예서', hanja: '霓瑞' } ] };
const codes = (r: ReturnType<typeof runPipeline>, h: string) => r.candidates.find(c => c.input.hangul === h)!.check.reasons.map(x => x.code);

test('excludeSimilar: 피할 이름과 발음이 비슷하면 제외', () => {
  const r = runPipeline({ ...base, options: { excludeSimilar: true } });
  expect(codes(r, '세은')).toEqual(['SIMILAR_EXCLUDED']);
  expect(codes(r, '세인')).toEqual([]);
});
test('excludeSimilar가 없으면 경고만', () => {
  const r = runPipeline(base);
  expect(codes(r, '세은')).toEqual([]);
});
test('excludeNames: 빼고 싶은 이름은 한자와 관계없이 제외', () => {
  const r = runPipeline({ ...base, options: { excludeNames: ['예서'] } });
  expect(codes(r, '예서')).toEqual(['USER_EXCLUDED']);
});
test('리포트: 설정으로 뺀 이름은 이유와 함께 따로', () => {
  const h = renderSimple(runPipeline({ ...base, options: { excludeSimilar: true, excludeNames: ['예서'] } }), { showAll: true });
  expect(h).toContain('설정으로 뺀 이름');
  expect(h).toContain('발음이 비슷');
  expect(h).toContain('빼기로 한 이름');
});
test('기본 리포트에는 뺀 이름 구역이 없고, 생각해 둔 이름은 설정상 제외 대상이어도 남기고 이유를 적음', () => {
  const r = runPipeline({ ...base, options: { excludeSimilar: true }, candidates: [{ hangul: '세은', hanja: '世銀', mine: true }, { hangul: '세은', hanja: '世珢' }, { hangul: '세인', hanja: '世璘' }, { hangul: '가나', hanja: '𠀀𠀀' }] });
  const h = renderSimple(r);
  expect(h).not.toContain('설정으로 뺀 이름');
  expect(h).not.toContain('쓸 수 없는 이름');
  expect(h).toContain('생각해 둔 이름이라 남겨 두었습니다');
  expect(h).toContain('발음이 비슷함');
  const all = renderSimple(r, { showAll: true });
  expect(all).toContain('설정으로 뺀 이름');
  expect(all).toContain('쓸 수 없는 이름');
});
