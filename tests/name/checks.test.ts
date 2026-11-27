import { test, expect } from 'vitest';
import { pronounce } from '../../src/name/pronounce.js';
import { checkCandidate, type AvoidName, type CandidateInput } from '../../src/name/checks.js';
import { loadInmyeong } from '../../src/data/load.js';

const run = (c: CandidateInput, ctx: { surname?: { hangul: string; hanja: string }; avoid?: AvoidName[]; dolim?: any } = {}) =>
  checkCandidate(c, { surname: ctx.surname ?? { hangul: '김', hanja: '金' }, avoid: ctx.avoid ?? [], dolim: ctx.dolim, inmyeong: loadInmyeong() });
const codes = (xs: { code: string }[]) => xs.map(x => x.code);

test('발음', () => { expect(pronounce('박나리')).toBe('방나리'); expect(pronounce('김은우')).toBe('기므누'); expect(pronounce('송학림')).toBe('송항님'); });
test('발음: 유음화·경음화·격음화', () => { expect(pronounce('신라')).toBe('실라'); expect(pronounce('박서')).toBe('박써'); expect(pronounce('백현')).toBe('배켠'); });
test('정상 후보는 통과', () => expect(run({ hangul: '서준', hanja: '瑞俊' })).toEqual({ eliminated: false, reasons: [], warnings: [] }));
test('인명용 아님 탈락', () => expect(run({ hangul: '민준', hanja: '敏𠀀' }).reasons[0].code).toBe('NOT_INMYEONG'));
test('음 불일치 탈락', () => expect(codes(run({ hangul: '민준', hanja: '敏瑞' }).reasons)).toContain('READING_MISMATCH'));
test('姬는 통과 + 내부코드 경고', () => { const r = run({ hangul: '희주', hanja: '姬珠' }); expect(r.eliminated).toBe(false); expect(codes(r.warnings)).toContain('COURT_NONSTANDARD'); });
test('두음: 理 → 이 허용', () => expect(run({ hangul: '이안', hanja: '理安' }).eliminated).toBe(false));
test('5자 초과 탈락', () => expect(codes(run({ hangul: '가나다라마', hanja: '家娜多羅馬' }).reasons)).toContain('TOO_LONG'));
test('돌림자 불일치 탈락', () => expect(codes(run({ hangul: '서준', hanja: '瑞俊' }, { dolim: { pos: 'last', hangul: '현', hanja: '炫' } }).reasons)).toContain('DOLIM_MISMATCH'));
test('또래 완전 일치 탈락', () => expect(run({ hangul: '서준', hanja: '瑞俊' }, { avoid: [{ hangul: '서준', relation: 'peer' }] }).reasons[0].code).toBe('PEER_SAME'));
test('또래 성까지 적어도 이름으로 비교', () => expect(run({ hangul: '서준', hanja: '瑞俊' }, { avoid: [{ hangul: '박서준', relation: 'peer' }] }).eliminated).toBe(true));
test('연음 후 발음 유사 경고', () => expect(codes(run({ hangul: '은우', hanja: '恩祐' }, { avoid: [{ hangul: '은후', relation: 'peer' }] }).warnings)).toContain('PEER_SIMILAR'));
test('웃어른 글자 겹침 경고', () => expect(codes(run({ hangul: '민수', hanja: '敏洙' }, { avoid: [{ hangul: '영수', hanja: '永洙', relation: 'elder' }] }).warnings)).toContain('ELDER_OVERLAP'));
test('흉자 경고', () => expect(codes(run({ hangul: '병준', hanja: '病俊' }).warnings)).toContain('BAD_CHAR'));
