import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computePillars } from '../src/saju/pillars.js';
import { checkCandidate, type AvoidName, type CandidateInput } from '../src/name/checks.js';
import { loadInmyeong } from '../src/data/load.js';
import { runPipeline } from '../src/pipeline.js';
import type { NamingInput } from '../src/types.js';

const codes = (xs: { code: string }[]) => xs.map(x => x.code);
const run = (c: CandidateInput, avoid: AvoidName[] = []) => checkCandidate(c, { surname: { hangul: '김', hanja: '金' }, avoid, inmyeong: loadInmyeong() });
const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;

test('R1 정자시 23시대 출생에 가짜 만세력 불일치 없음', () => {
  expect(codes(computePillars({ calendar: 'solar', year: 2024, month: 3, day: 10, hour: 23, minute: 50 }).notes)).not.toContain('MANSE_MISMATCH');
});
test('R2 서머타임 시기 절입 경계 (1988 망종 11:15Z = KDT 21:15)', () => {
  expect(codes(computePillars({ calendar: 'solar', year: 1988, month: 6, day: 5, hour: 22, minute: 40 }).notes)).toContain('JEOLIP_BOUNDARY');
});
test('R3 외자 후보는 피할 이름의 이름 부분 전체와 비교', () => {
  expect(run({ hangul: '우', hanja: '祐' }, [{ hangul: '김은우', relation: 'peer' }]).eliminated).toBe(false);
  expect(codes(run({ hangul: '영', hanja: '永' }, [{ hangul: '김영수', hanja: '金永洙', relation: 'elder' }]).warnings)).toContain('ELDER_OVERLAP');
});
test('R4 빈 이름·한글 아닌 이름은 탈락', () => {
  expect(codes(run({ hangul: '', hanja: '' }).reasons)).toContain('INVALID_NAME');
  expect(codes(run({ hangul: '준a', hanja: '俊' }).reasons)).toContain('INVALID_NAME');
});
test('R5 목록에 없는 글자 문구는 확인 필요를 알림', () => {
  const r = run({ hangul: '민준', hanja: '敏𠀀' }).reasons.find(x => x.code === 'NOT_INMYEONG')!;
  expect(r.message).toContain('대법원 인명용 한자 조회');
});
test('R6 성 한글·한자 글자 수가 다르면 입력 오류', () => {
  expect(() => runPipeline({ ...sample, surname: { hangul: '남궁', hanja: '南' } })).toThrow(/성/);
});
