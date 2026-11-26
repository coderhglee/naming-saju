import { test, expect } from 'vitest';
import { wonhoek, sagyeok, reduce81, isGilsu, choseongPattern, dolimFeasible, criteriaA, suriElement } from '../../src/name/strokes.js';

test('원획', () => { expect(wonhoek('洪')).toBe(10); expect(wonhoek('金')).toBe(8); expect(wonhoek('李')).toBe(7); expect(wonhoek('𠀀')).toBeNull(); });
test('4격', () => expect(sagyeok([8], [3, 4])).toEqual({ won: 7, hyeong: 11, i: 12, jeong: 15 })); // 金8 大3 中4
test('외자 원격·이격', () => expect(sagyeok([8], [3])).toMatchObject({ won: 4, i: 9 }));
test('복성은 성 획수를 합침', () => expect(sagyeok([9, 9], [5, 5]).hyeong).toBe(23));
test('81 초과 감산', () => expect(reduce81(85)).toBe(5));
test('길수 목록', () => { expect(isGilsu(81)).toBe(true); expect(isGilsu(2)).toBe(false); expect(isGilsu(52)).toBe(true); });
test('수리오행', () => { expect(suriElement(11)).toBe('木'); expect(suriElement(20)).toBe('水'); expect(suriElement(15)).toBe('土'); });
test.each([
  ['민기태', '길'], // 水木火: 순방향 상생
  ['기민서', '길'], // 木水金: 역방향 상생
  ['수민지', '길'], // 金水金: 양끝이 가운데를 생함
  ['이목금', '흉'], // 土水木: 土剋水 인접 상극
  ['고경구', '중립'], // 木木木
])('초성 배열 %s → %s', (n, e) => expect(choseongPattern(n)).toBe(e));
test('돌림자 81수리 가능성', () => {
  expect(dolimFeasible(['金'], { pos: 'middle', hanja: '大' })).toBe(true);
});
test('기준 A 묶음', () => {
  const a = criteriaA(['金'], ['大', '中'], '김대중')!;
  expect(a.sagyeok.jeong).toBe(15);
  expect(a.allGil).toBe(false); // 원격 7 길, 형격 11 길, 이격 12 흉
});
