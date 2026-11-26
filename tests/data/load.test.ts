import { test, expect } from 'vitest';
import { loadInmyeong, loadRadicals, loadUnihan } from '../../src/data/load.js';

test('인명용 한자: 재조회 누락분과 내부코드 복원분', () => {
  const m = loadInmyeong();
  expect(m.size).toBe(9099);
  expect(m.get('弩')?.readings).toContain('노');
  expect(m.get('冕')?.status).toBe('court_db_nonstandard_code');
});
test('214부수', () => {
  const r = loadRadicals();
  expect(r.size).toBe(214);
  expect(r.get(85)).toMatchObject({ ohaeng: ['水'], strength: '強' });
  expect(r.get(9)?.ohaeng).toEqual(['火']);
  expect(r.get(99)?.status).toBe('missing_in_paper');
});
test('unihan 원획 재료', () => {
  expect(loadUnihan().get('洪')).toMatchObject({ radical: 85, residual: 6 });
});
