import { expect, test } from 'vitest';
import { comboCandidates } from '../src/data/syllable-combos.js';
import { dolimFits } from '../src/name/checks.js';

const 준 = { pos: 'last' as const, hangul: '준', hanja: '俊' };
test('돌림자 자리에 그 글자가 있는 이름만 맞다', () => {
  expect(dolimFits('시준', 준)).toBe(true);
  expect(dolimFits('준서', 준)).toBe(false);
  expect(dolimFits('준서', { ...준, pos: 'middle' })).toBe(true);
});
test('돌림자를 주면 음절 조합 후보는 돌림자 자리가 맞는 이름만', () => {
  const all = comboCandidates('M');
  const d = comboCandidates('M', { dolim: 준 });
  expect(d.length).toBeGreaterThan(0);
  expect(d.every(c => c.last === '준')).toBe(true);
  expect(d.map(c => c.name)).toEqual(all.filter(c => c.last === '준').map(c => c.name));
});
