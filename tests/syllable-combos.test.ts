import { describe, expect, test } from 'vitest';
import { syllableStats, comboCandidates, rankedNames } from '../src/data/syllable-combos.js';

describe('음절 통계', () => {
  test('여아 첫 자리 "서", 끝 자리 "윤" 빈도가 0보다 크고, 자리별로 따로 센다', () => {
    const s = syllableStats();
    expect(s.first.get('서')!.F).toBeGreaterThan(0);
    expect(s.last.get('윤')!.F).toBeGreaterThan(0);
    expect(s.last.get('서')?.F ?? 0).toBeLessThan(s.first.get('서')!.F);
  });
  test('2음절 이름만 센다("명 미정", "설" 제외)', () => {
    expect(rankedNames().has('명 미정')).toBe(false);
    expect([...rankedNames()].every(n => n.length === 2)).toBe(true);
  });
});

describe('음절 조합 후보', () => {
  const list = comboCandidates('F', { limit: 200 });
  test('전국·시도별 상위 20위에 든 이름(남녀 모두)은 없다', () => {
    const ranked = rankedNames();
    expect(list.length).toBeGreaterThan(50);
    for (const c of list) expect(ranked.has(c.name)).toBe(false);
    for (const n of ['서윤', '이솔', '재이', '하준', '하나', '예지']) expect(list.map(c => c.name)).not.toContain(n);
  });
  test('첫 글자는 여아 이름 첫 자리에, 끝 글자는 끝 자리에 쓰인 음절이다', () => {
    const s = syllableStats();
    for (const c of list) {
      expect(s.first.get(c.first)!.F).toBeGreaterThan(0);
      expect(s.last.get(c.last)!.F).toBeGreaterThan(0);
    }
  });
  test('같은 음절 반복 없음, 여아 비율 0.6 이상, 점수 내림차순', () => {
    for (const c of list) { expect(c.first).not.toBe(c.last); expect(c.femaleShare).toBeGreaterThanOrEqual(0.6); }
    for (let i = 1; i < list.length; i++) expect(list[i - 1].score).toBeGreaterThanOrEqual(list[i].score);
  });
  test('받침 없는 첫 글자 뒤에 같은 모음의 ㅇ 음절이 오는 조합(하아·나아·지이)은 뺀다', () => {
    const all = comboCandidates('F').map(c => c.name);
    for (const n of ['하아', '나아', '다아', '지이']) expect(all).not.toContain(n);
  });
  test('limit을 지킨다', () => {
    expect(comboCandidates('F', { limit: 10 })).toHaveLength(10);
  });
});
