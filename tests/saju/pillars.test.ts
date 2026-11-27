import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computePillars, toStrings } from '../../src/saju/pillars.js';

const L19 = JSON.parse(readFileSync('data/lee2019_test_cases.json', 'utf8')) as Record<string, any>[];
const JG = JSON.parse(readFileSync('data/lee2018_jonggyeok_cases.json', 'utf8')) as Record<string, any>[];
const BR_MID: Record<string, number> = { 子: 0, 丑: 2, 寅: 4, 卯: 6, 辰: 8, 巳: 10, 午: 12, 未: 14, 申: 16, 酉: 18, 戌: 20, 亥: 22 };

test.each(L19)('이재승 2019 $id 간지', (c) => {
  const [d, t] = (c.solar_datetime_corrected ?? c.solar_datetime).split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const r = computePillars({ calendar: 'solar', year: y, month: m, day, hour: parseInt(t), minute: 0 });
  expect(toStrings(r.pillars)).toEqual(c.pillars_ymdh);
});
test.each(JG)('종격 2018 $id 간지 (시는 지지 중앙 + 30분)', (c) => {
  const birth = c.birth_corrected ?? c.birth;
  const lunar = birth.startsWith('음력');
  const [y, m, day] = birth.split(' ')[1].split('-').map(Number);
  const br = birth.split(' ')[2][0];
  const r = computePillars({ calendar: lunar ? 'lunar' : 'solar', year: y, month: m, day, hour: BR_MID[br], minute: 30 });
  expect(toStrings(r.pillars)).toEqual(c.pillars_ymdh);
});
test('정자시: 보정 후 23시대는 다음 날 일주 + JASI_NOTE', () => {
  const r = computePillars({ calendar: 'solar', year: 2024, month: 3, day: 10, hour: 23, minute: 59 });
  expect(r.correctedTime.hour).toBe(23);
  expect(r.pillars.day).toEqual({ stem: '甲', branch: '戌' });
  expect(r.notes.map(n => n.code)).toContain('JASI_NOTE');
});
test('윤달 음력 입력', () => {
  const a = computePillars({ calendar: 'lunar', year: 2020, month: 4, day: 1, isLeapMonth: true, hour: 12, minute: 30 });
  const b = computePillars({ calendar: 'solar', year: 2020, month: 5, day: 23, hour: 12, minute: 30 });
  expect(a.pillars).toEqual(b.pillars);
});
test('절입 ±2시간이면 JEOLIP_BOUNDARY', () => {
  const r = computePillars({ calendar: 'solar', year: 2024, month: 2, day: 4, hour: 18, minute: 0 });
  expect(r.notes.map(n => n.code)).toContain('JEOLIP_BOUNDARY');
});
test('평범한 날은 경고 없음', () => {
  const r = computePillars({ calendar: 'solar', year: 2024, month: 6, day: 15, hour: 12, minute: 0 });
  expect(r.notes).toEqual([]);
});
