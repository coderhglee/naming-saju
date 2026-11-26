import { test, expect } from 'vitest';
import { eumScore } from '../../src/name/eumohaeng.js';
import { decompose } from '../../src/name/hangul.js';

const none = { iVowel: 'none', ieungFinal: '水' } as const;
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

test('자모 분해', () => expect(decompose('곽')).toEqual({ cho: 'ㄱ', jung: 'ㅘ', jong: 'ㄱ' }));
test('반기문 (2017a p.494)', () => expect(eumScore('반기문', none)).toEqual({ 木: 140, 火: 100, 土: 60, 金: 0, 水: 0 }));
test('이병철 (2017a p.495)', () => expect(eumScore('이병철', none)).toEqual({ 木: 40, 火: 30, 土: 30, 金: 70, 水: 130 }));
test('이대호 (논문 표기 오류 정정)', () => expect(eumScore('이대호', none)).toEqual({ 木: 40, 火: 60, 土: 0, 金: 0, 水: 200 }));
test('기본 설정 ㅣ=土: 이 → 水60 土40', () => expect(eumScore('이')).toEqual({ 木: 0, 火: 0, 土: 40, 金: 0, 水: 60 }));
test('겹모음 ㅘ는 ㅗ20 ㅏ20', () => expect(eumScore('와')).toEqual({ 木: 20, 火: 0, 土: 0, 金: 0, 水: 80 }));
test('외자·복성 합계', () => { expect(sum(eumScore('김솔'))).toBe(200); expect(sum(eumScore('남궁민'))).toBe(300); });
test('받침 ㅇ 옵션', () => expect(eumScore('앙', { iVowel: '土', ieungFinal: '木' }).木).toBe(70));
