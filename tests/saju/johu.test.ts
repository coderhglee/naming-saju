import { test, expect } from 'vitest';
import { judgeJohu } from '../../src/saju/johu.js';
import { checkNaegyeok } from '../../src/saju/naegyeok.js';
import { quantify } from '../../src/saju/quantify.js';
import { fromStrings } from '../../src/saju/pillars.js';

const J = (...s: string[]) => { const p = fromStrings(s); return judgeJohu(p, quantify(p)); };
const N = (...s: string[]) => { const p = fromStrings(s); return checkNaegyeok(p, quantify(p)); };

test('예8 丑월 미충족 → 火木', () => expect(J('丙申', '辛丑', '癸卯', '己未')).toMatchObject({ target: 'hanseup', satisfied: false, yongsin: ['火', '木'] }));
test('예9 午월 미충족 → 水金, 丑辰 길', () => expect(J('丙申', '甲午', '辛巳', '壬辰')).toMatchObject({ target: 'nanjo', satisfied: false, yongsin: ['水', '金'], goodBranches: ['丑', '辰'] }));
test('예10 丑월 火44 → 충족', () => expect(J('己巳', '丁丑', '戊子', '丁巳').satisfied).toBe(true));
test('예11 子월 미충족', () => expect(J('丙申', '庚子', '庚寅', '癸未').satisfied).toBe(false));
test('예12 丑월 子시: 기준 45, 木火 36 → 미충족', () => expect(J('乙未', '己丑', '甲午', '甲子').satisfied).toBe(false));
test('예5 申월 → 대상 아님', () => expect(J('戊午', '庚申', '丁卯', '甲辰').target).toBeNull());
test('각주 34: 丙 일간 子월 신강이면 충족', () => expect(J('丙午', '丙子', '丙午', '甲午').satisfied).toBe(true));
test('내격: 예3 癸가 亥에 통근', () => expect(N('乙丑', '己卯', '癸亥', '丙辰').naegyeok).toBe(true));
test('내격: 예4 乙이 未 중기 乙에 통근', () => expect(N('戊午', '辛酉', '乙未', '壬午').naegyeok).toBe(true));
test('내격 아님: 신약인데 일간·인성 뿌리 없음 (종격 예8)', () => expect(N('戊戌', '戊午', '乙酉', '乙酉').naegyeok).toBe(false));
