import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline, stableStringify } from '../src/pipeline.js';
import { renderHtml } from '../src/report/html.js';
import { buildPayload } from '../src/llm/boundary.js';
import type { NamingInput } from '../src/types.js';

const sampleInput = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const run = (i: NamingInput) => stableStringify(runPipeline(i));

test('결정론', () => expect(run(sampleInput)).toBe(run(sampleInput)));
test('또래와 같은 이름은 탈락, 나머지는 순위', () => {
  const r = runPipeline(sampleInput);
  expect(r.candidates.find(c => c.id === '민준/敏俊')!.check.eliminated).toBe(true);
  expect(r.candidates.filter(c => c.rank).map(c => c.rank!.position)).toEqual([1, 2, 3, 4]);
});
test('전원 탈락이어도 리포트 생성', () => {
  const r = runPipeline({ ...sampleInput, candidates: [{ hangul: '가나', hanja: '𠀀𠀀' }] });
  expect(r.candidates.filter(c => !c.check.eliminated)).toHaveLength(0);
  expect(renderHtml(r)).toContain('탈락');
});
test('리포트에 해석값 배지와 출처 섹션', () => { const h = renderHtml(runPipeline(sampleInput)); expect(h).toContain('해석값'); expect(h).toContain('이재승'); expect(h).toContain('<!doctype html>'); });
test('검증 실패 서술은 버림', () => {
  const r = runPipeline({ ...sampleInput, narratives: [{ candidateId: '서준/瑞俊', text: '총점 123.45점' }] });
  expect(r.notes.map(n => n.code)).toContain('NARRATIVE_REJECTED');
  expect(r.candidates.find(c => c.id === '서준/瑞俊')!.narrative).toBeUndefined();
});
test('실제 결과의 LLM 페이로드에 개인정보 없음', () => {
  const s = JSON.stringify(buildPayload(runPipeline(sampleInput)));
  for (const x of ['2024', '김철수', '이영희', '영수', '김해']) expect(s).not.toContain(x);
});
test('HTML 이스케이프', () => {
  const h = renderHtml(runPipeline({ ...sampleInput, candidates: [{ hangul: '가나', hanja: '<s>' }] }));
  expect(h).not.toContain('<s>');
  expect(h).toContain('&lt;s&gt;');
});
