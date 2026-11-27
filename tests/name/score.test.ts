import { test, expect } from 'vitest';
import { scoreB, rank } from '../../src/name/score.js';
import { toRoles } from '../../src/saju/yongsin.js';
import type { YongsinSet } from '../../src/types.js';

const S1: YongsinSet = { id: 'S1', label: 'S1', roles: toRoles(['木'], ['水'], ['火']), basis: [] }; // 木용 水희 火길 金기 土구
const S2: YongsinSet = { id: 'S2', label: 'S2', roles: toRoles(['火'], ['土'], []), basis: [] };    // 火용 土희 水기 金구 木한
const ctx = { urgent: false, goodBranches: [] as any[] };

// 이수민 음오행(ㅣ=土): 水60 土110 金60 火70 木0 (합 300)
// S1: eum = (60·0.7 + 110·−0.5 + 60·−1 + 70·0.4)/300·100 = −15 / ja: 洙 水強(0.7·1), 旼 日부 火強(0.4·1) → 55 / bae: 李木-洙水 상생 +1, 洙水-旼火 상극 −1 → 0
// total = 0.4·−15 + 0.4·55 + 0.2·0 = 16
test('S1 손계산', () => expect(scoreB('이수민', ['李'], ['洙', '旼'], S1, ctx)).toEqual({ setId: 'S1', eum: -15, ja: 55, bae: 0, total: 16 }));
// S2: eum = (60·−1 + 110·0.7 + 60·−0.5 + 70·1)/300·100 = 19 / ja: (−1 + 1)/2 = 0 / bae 0 → total 7.6
test('S2 손계산', () => expect(scoreB('이수민', ['李'], ['洙', '旼'], S2, ctx)).toEqual({ setId: 'S2', eum: 19, ja: 0, bae: 0, total: 7.6 }));
test('정렬 키는 세트별 최솟값, 따르는 세트는 최댓값', () => {
  const a = { id: 'A', scores: [scoreB('이수민', ['李'], ['洙', '旼'], S1, ctx), scoreB('이수민', ['李'], ['洙', '旼'], S2, ctx)] };
  const b = { id: 'B', scores: [{ setId: 'S1', eum: 0, ja: 0, bae: 0, total: 10 }, { setId: 'S2', eum: 0, ja: 0, bae: 0, total: 9 }] };
  const r = rank([a, b]);
  expect(r.map(x => x.id)).toEqual(['B', 'A']);
  expect(r[1]).toMatchObject({ key: 7.6, followsSet: 'S1' });
});
test('urgent면 성-첫 글자 상극을 0으로', () => {
  expect(scoreB('이현', ['李'], ['鉉'], S1, ctx).bae).toBe(-100);
  expect(scoreB('이현', ['李'], ['鉉'], S1, { urgent: true, goodBranches: [] }).bae).toBe(0);
});
test('조후 길한 지지 글자 가점', () => {
  const plain = scoreB('김진', ['金'], ['辰'], S1, ctx).ja; // 土 구신 −0.5 → +0.4 = −0.1 (상한 1.0 미만)
  expect(scoreB('김진', ['金'], ['辰'], S1, { urgent: false, goodBranches: ['辰'] }).ja).toBeCloseTo(plain + 40, 5);
});
test('동점이면 경고가 적은 후보가 위', () => {
  const s = (t: number) => [{ setId: 'S1', eum: 0, ja: 0, bae: 0, total: t }];
  const r = rank([{ id: 'A/珢', scores: s(10), warnCount: 2 }, { id: 'B/銀', scores: s(10), warnCount: 1 }]);
  expect(r.map(x => x.id)).toEqual(['B/銀', 'A/珢']);
});
