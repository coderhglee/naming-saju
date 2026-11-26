import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple } from '../src/report/simple.js';
import { dictInfo, COMMON_FREQ } from '../src/name/dict.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const base: NamingInput = { ...sample, surname: { hangul: '이', hanja: '李' }, gender: '여', avoid: [], candidates: [
  { hangul: '아이', hanja: '娥珥' }, { hangul: '유서', hanja: '琉瑞' }, { hangul: '수유', hanja: '洙琉' }, { hangul: '서린', hanja: '瑞璘' } ] };
const cand = (r: ReturnType<typeof runPipeline>, h: string) => r.candidates.find(c => c.input.hangul === h)!;

describe('사전 캐시 조회', () => {
  test('소서: 일반어·전문 분야 없음만 남기고 어미(-소서)·역사·지명 뜻은 뺀다', () => {
    const d = dictInfo('소서')!;
    const origins = d.everyday.map(s => s.origin);
    expect(origins).toContain('小暑');
    expect(origins).not.toContain('少西');
    expect(origins).not.toContain('小西');
    expect(d.everyday.every(s => s.word.replace(/[-^]/g, '') === '소서' && !s.word.startsWith('-'))).toBe(true);
    expect(dictInfo('이유서')!.everyday.map(s => s.origin)).toContain('理由書');
  });
  test('조회하지 않은 단어는 undefined', () => {
    expect(dictInfo('없는말')).toBeUndefined();
  });
  test('자주 쓰는 말 기준은 자막 빈도 100', () => {
    expect(COMMON_FREQ).toBe(100);
    expect(dictInfo('아이')!.subtitleFreq).toBeGreaterThanOrEqual(COMMON_FREQ);
  });
});

describe('단어 검사', () => {
  test('excludeWords: 자주 쓰는 말(아이), 성까지 붙여 단어가 되는 이름(이유서)은 제외', () => {
    const r = runPipeline({ ...base, options: { excludeWords: true } });
    expect(cand(r, '아이').check.reasons.map(x => x.code)).toEqual(['WORD_EXCLUDED']);
    expect(cand(r, '유서').check.reasons[0].message).toContain('이유서');
  });
  test('excludeWords: 드문 사전 단어(수유)는 경고만 남기고 뜻을 보여준다', () => {
    const r = runPipeline({ ...base, options: { excludeWords: true } });
    const c = cand(r, '수유');
    expect(c.check.eliminated).toBe(false);
    const w = c.check.warnings.find(x => x.code === 'DICT_WORD')!;
    expect(w.message).toContain('授乳');
  });
  test('사전에 없는 이름(서린)은 경고 없음', () => {
    const r = runPipeline({ ...base, options: { excludeWords: true } });
    expect(cand(r, '서린').check.warnings.filter(x => x.code.startsWith('DICT'))).toEqual([]);
  });
  test('옵션이 없으면 제외하지 않고 경고만', () => {
    const r = runPipeline(base);
    expect(cand(r, '아이').check.eliminated).toBe(false);
    expect(cand(r, '아이').check.warnings.some(x => x.code === 'DICT_WORD')).toBe(true);
  });
  test('리포트에 같은 소리 단어와 출처를 표시', () => {
    const html = renderSimple(runPipeline({ ...base, options: { excludeWords: true } }));
    expect(html).toContain('같은 소리의 단어');
    expect(html).toContain('우리말샘');
  });
});
