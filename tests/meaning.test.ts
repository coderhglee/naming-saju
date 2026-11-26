import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadInmyeong } from '../src/data/load.js';
import { meaningOf, meaningWarnings } from '../src/name/meaning.js';
import { runPipeline } from '../src/pipeline.js';
import { renderHtml } from '../src/report/html.js';
import { buildPayload } from '../src/llm/boundary.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;

test('인명용 한자에 법원 사전 뜻이 실림', () => expect(loadInmyeong().get('銀')!.meaning).toContain('은빛'));
test('뜻 표기에서 "음 : " 머리말 제거', () => expect(meaningOf('世')).toBe('인간(세)'));
test('부정적 부수 뜻 경고: 珢의 "부르터 배어진 흔적"', () => {
  const w = meaningWarnings('珢');
  expect(w.map(x => x.code)).toEqual(['MEANING_NEGATIVE']);
  expect(w[0].interpretive).toBe(true);
});
test('좋은 뜻 글자는 경고 없음', () => { expect(meaningWarnings('銀')).toEqual([]); expect(meaningWarnings('瑞')).toEqual([]); });
test('파이프라인 후보 경고에 뜻 경고 포함', () => {
  const r = runPipeline({ ...sample, candidates: [{ hangul: '세은', hanja: '世珢' }] });
  expect(r.candidates[0].check.warnings.map(w => w.code)).toContain('MEANING_NEGATIVE');
  expect(r.candidates[0].meanings).toEqual([{ char: '世', meaning: '인간(세)' }, { char: '珢', meaning: meaningOf('珢') }]);
});
test('LLM 뜻 풀이: 검증 통과분만 실리고 "LLM 해석" 표시', () => {
  const r = runPipeline({ ...sample, candidates: [{ hangul: '서준', hanja: '瑞俊' }], meaningNotes: [
    { candidateId: '서준/瑞俊', text: '상서로운 뛰어난 사람' },
    { candidateId: '서준/瑞俊', text: '金이 용신인 상서로운 이름 99점' },
  ] });
  expect(r.candidates[0].meaningNote).toBe('상서로운 뛰어난 사람');
  expect(r.notes.map(n => n.code)).toContain('MEANING_NOTE_REJECTED');
  const h = renderHtml(r);
  expect(h).toContain('상서로운 뛰어난 사람');
  expect(h).toContain('LLM 해석');
  expect(h).toContain('상서(서)');
});
test('LLM 페이로드에 글자 뜻 포함(개인정보 없음)', () => {
  const p = buildPayload(runPipeline({ ...sample, candidates: [{ hangul: '서준', hanja: '瑞俊' }] }));
  expect(p.candidates[0].meanings[0]).toEqual({ char: '瑞', meaning: meaningOf('瑞') });
});
