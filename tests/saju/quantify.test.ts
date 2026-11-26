import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { quantify } from '../../src/saju/quantify.js';
import { fromStrings } from '../../src/saju/pillars.js';

const L19 = JSON.parse(readFileSync('data/lee2019_test_cases.json', 'utf8')) as Record<string, any>[];
test.each(L19)('이재승 2019 $id 계량', (c) => {
  const q = quantify(fromStrings(c.pillars_ymdh));
  expect(q.support).toBe(c.recomputed.합);
  expect(q.stage).toBe(c.recomputed.단계);
  expect(q.byElement).toEqual(c.recomputed.원소);
});
test('예4: 未 지장간 乙은 점수에 넣지 않음', () => {
  expect(quantify(fromStrings(['戊午', '辛酉', '乙未', '壬午'])).byGroup.비겁).toBe(20);
});
test('override로 위치 오행 바꾸기', () => {
  const q = quantify(fromStrings(['戊午', '辛酉', '乙未', '壬午']), { db: '木' });
  expect(q.byGroup.비겁).toBe(41);
});
