import { test, expect } from 'vitest';
import { deriveYongsin, toRoles } from '../../src/saju/yongsin.js';
import { judgeGyeok } from '../../src/saju/gyeokguk.js';
import { fromStrings } from '../../src/saju/pillars.js';
import type { Element, Role, YongsinSet } from '../../src/types.js';

const yong = (s: string[]) => deriveYongsin(fromStrings(s)).sets;
const useOf = (set: YongsinSet) => (Object.entries(set.roles) as [Element, Role][]).filter(([, r]) => r === '용신').map(([e]) => e).sort();

test('toRoles', () => expect(toRoles(['木'], ['水'], ['火'])).toEqual({ 木: '용신', 水: '희신', 火: '길신', 金: '기신', 土: '구신' }));
test('예3 신약 식상 과다 → 용 金, 희 水', () => { const [s] = yong(['乙丑', '己卯', '癸亥', '丙辰']); expect(s.roles.金).toBe('용신'); expect(s.roles.水).toBe('희신'); });
test('예4 신약 관성 과다 → 용 水, 희 木', () => { const [s] = yong(['戊午', '辛酉', '乙未', '壬午']); expect(s.roles.水).toBe('용신'); expect(s.roles.木).toBe('희신'); });
test('예5 중화신약: 억부 火/木 + 정재격 식상·관성(土·水)', () => {
  const sets = yong(['戊午', '庚申', '丁卯', '甲辰']);
  expect(sets.map(s => s.id).sort()).toEqual(['eokbu', 'gyeok']);
  expect(judgeGyeok(fromStrings(['戊午', '庚申', '丁卯', '甲辰'])).gyeok).toBe('정재격');
  expect(sets.find(s => s.id === 'eokbu')!.roles.火).toBe('용신');
  expect(useOf(sets.find(s => s.id === 'gyeok')!)).toEqual(['土', '水'].sort());
});
test('예6 중화신강: 억부 용 火 / 칠살격 → 식상 木', () => {
  const sets = yong(['丁酉', '甲辰', '壬申', '己酉']);
  expect(sets.find(s => s.id === 'eokbu')!.roles.火).toBe('용신');
  expect(judgeGyeok(fromStrings(['丁酉', '甲辰', '壬申', '己酉'])).gyeok).toBe('칠살격');
  expect(sets.find(s => s.id === 'gyeok')!.roles.木).toBe('용신');
});
test('예7 신강 비겁 과다 → 용 金, 희 土, 길 火', () => { const [s] = yong(['乙卯', '己卯', '甲子', '己巳']); expect([s.roles.金, s.roles.土, s.roles.火]).toEqual(['용신', '희신', '길신']); });
test('예8 조후 우선 → 용 火, 희 木', () => { const s = yong(['丙申', '辛丑', '癸卯', '己未']); expect(s).toHaveLength(1); expect(s[0].id).toBe('johu'); expect(s[0].roles.火).toBe('용신'); expect(s[0].roles.木).toBe('희신'); });
test('예10 조후 충족 → 억부 신강: 용 水', () => { const [s] = yong(['己巳', '丁丑', '戊子', '丁巳']); expect(s.id).toBe('eokbu'); expect(s.roles.水).toBe('용신'); });
test('예2 통관 金이 길신 이상', () => { const sets = yong(['戊戌', '己未', '壬子', '庚子']); for (const s of sets) expect(['용신', '희신', '길신']).toContain(s.roles.金); });
