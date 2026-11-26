import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildPayload, validateNarrative } from '../../src/llm/boundary.js';

const sample = JSON.parse(readFileSync('tests/fixtures/sample-result.json', 'utf8'));
test('페이로드에 개인정보 없음', () => { const s = JSON.stringify(buildPayload(sample)); for (const x of ['2024', '甲辰', '영수', '김철수']) expect(s).not.toContain(x); });
test('페이로드에 채점 결과는 있음', () => { const p = buildPayload(sample); expect(p.candidates[0].scores[0].total).toBe(16); expect(p.sets[0].roles.木).toBe('용신'); });
test('틀린 숫자 문장 거부', () => expect(validateNarrative('기준 B 총점 99.9점입니다.', sample).ok).toBe(false));
test('맞는 숫자 문장 통과', () => expect(validateNarrative('기준 B 총점 16점으로 1위입니다.', sample).ok).toBe(true));
test('틀린 용신 문장 거부', () => expect(validateNarrative('이 사주의 용신은 金입니다.', sample).ok).toBe(false));
test('맞는 문장 통과', () => expect(validateNarrative('용신 木을 보완하는 이름입니다.', sample).ok).toBe(true));
test('오행 + 역할 순서가 바뀌어도 검사', () => expect(validateNarrative('火가 기신이라 피했습니다.', sample).ok).toBe(false));
