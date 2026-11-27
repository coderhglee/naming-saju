import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { plainCons } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const base: NamingInput = { ...sample, gender: '여', avoid: [{ hangul: '서윤', relation: 'peer' }],
  options: { excludePopular: { recentYears: 19, maxRank: 20 }, excludeSimilar: true, namer: { mode: 'blend', weight: 0.6, minScore: 72 } },
  namerGrades: { 지유: { grade: '중', score: 50, reason: '흔하다' } },
  candidates: [{ hangul: '서아', hanja: '瑞娥', mine: true }, { hangul: '서아', hanja: '瑞雅' }, { hangul: '지유', hanja: '智柔', mine: true }, { hangul: '서연', hanja: '瑞姸', mine: true }] };
const r = runPipeline(base);
const c = (id: string) => r.candidates.find(x => x.id === id)!;

test('생각해 둔 이름은 사용자 설정 제외(흔한 이름·비슷한 이름·작명가 점수)에 걸려도 남기고 경고로 바꾼다', () => {
  expect(c('서아/瑞娥').check.eliminated).toBe(false);
  expect(c('서아/瑞娥').check.warnings.map(w => w.code)).toContain('MINE_KEPT');
  expect(c('지유/智柔').check.eliminated).toBe(false);
  expect(c('지유/智柔').check.warnings.filter(w => w.code === 'MINE_KEPT').map(w => w.message).join(' ')).toMatch(/작명가/);
  expect(c('서아/瑞娥').rank).toBeDefined();
});
test('생각해 둔 이름이 아니면 그대로 제외', () => {
  expect(c('서아/瑞雅').check.eliminated).toBe(true);
  expect(c('서아/瑞雅').check.reasons[0].code).toBe('POPULAR_EXCLUDED');
});
test('리포트에는 "생각해 둔 이름이라 남겨 두었습니다"로 원래 사유를 보여 준다', () => {
  expect(plainCons(c('서아/瑞娥'), r).join(' ')).toMatch(/생각해 둔 이름이라 남겨 두었습니다/);
});
