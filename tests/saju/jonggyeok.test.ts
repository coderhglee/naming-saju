import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { detectHapChung, sensitivity } from '../../src/saju/hapchung.js';
import { jonggyeokSignals } from '../../src/saju/jonggyeok.js';
import { deriveYongsin } from '../../src/saju/yongsin.js';
import { quantify } from '../../src/saju/quantify.js';
import { fromStrings } from '../../src/saju/pillars.js';
import type { Element, Role } from '../../src/types.js';

const JG = JSON.parse(readFileSync('data/lee2018_jonggyeok_cases.json', 'utf8')) as Record<string, any>[];
const detectable = JG.filter((c) => c.expect_signal && c.id !== '예7');

test.each(detectable)('종격 $id: 신호와 참고 용신', (c) => {
  const p = fromStrings(c.pillars_ymdh);
  const r = jonggyeokSignals(p, quantify(p));
  expect(r.signals.length).toBeGreaterThan(0);
  const good = (Object.entries(r.refSet!.roles) as [Element, Role][]).filter(([, x]) => x === '용신' || x === '희신').map(([e]) => e).sort();
  expect(good).toEqual([...c.yongsin].sort());
});
// 예7(甲己合土 화격)은 천간합 기반이라 v1 신호로 검출하지 못함 (설계 7.4)
test.todo('종격 예7 천간합 화격 검출');

test('예9 방합 巳午未 火', () => {
  expect(detectHapChung(fromStrings(['癸巳', '己未', '壬午', '丙午'])).banghap[0].el).toBe('火');
});
test('천간합·지지충 감지', () => {
  const h = detectHapChung(fromStrings(['甲子', '己巳', '丙午', '辛卯']));
  expect(h.cheonganHap.map(x => x[2]).sort()).toEqual(['水', '土'].sort());
  expect(h.chung.length).toBeGreaterThan(0);
});
test('민감도: 申子辰 수국이면 辰을 水로 다시 계산', () => {
  const p = fromStrings(['甲申', '丙子', '壬辰', '庚戌']);
  const s = sensitivity(p);
  expect(s.altQuant!.byElement.水).toBeGreaterThan(quantify(p).byElement.水);
});
test('deriveYongsin: 종격 신호가 있으면 jonggyeok 세트와 경고', () => {
  const r = deriveYongsin(fromStrings(['丁亥', '癸卯', '丁未', '甲辰']));
  expect(r.sets.map(s => s.id)).toContain('jonggyeok');
  expect(r.notes.map(n => n.code)).toContain('JONGGYEOK_SUSPECT');
});
