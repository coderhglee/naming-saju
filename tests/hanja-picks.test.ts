import { expect, test } from 'vitest';
import { validateHanjaPicks, toPicks } from '../src/llm/hanja.js';

const offered = { 서: ['瑞', '書', '序'], 린: ['璘', '潾'] };

test('제시한 음절마다 제시한 한자 안에서 1~2자를 고르면 통과', () => {
  const out = { picks: [
    { syllable: '서', hanja: ['瑞', '書'], reason: '상서로울 서, 뜻이 밝다' },
    { syllable: '린', hanja: ['璘'], reason: '옥빛, 金 기운' },
  ] };
  expect(validateHanjaPicks(out, offered)).toEqual([]);
  expect(toPicks(out)).toEqual({ 서: ['瑞', '書'], 린: ['璘'] });
});

test('목록 밖 한자, 3자 이상, 빠진 음절, 이유 없음은 문제로 보고한다', () => {
  const out = { picks: [
    { syllable: '서', hanja: ['瑞', '書', '序'], reason: 'x' },
    { syllable: '린', hanja: ['麟'], reason: '' },
  ] };
  const p = validateHanjaPicks(out, { ...offered, 온: ['溫'] });
  expect(p).toContain('고른 수 오류: 서 3자');
  expect(p).toContain('목록 밖 한자: 린 麟');
  expect(p).toContain('이유 없음: 린');
  expect(p).toContain('빠진 음절: 온');
});

test('입력에 없는 음절이나 같은 한자 반복도 잡는다', () => {
  const p = validateHanjaPicks({ picks: [
    { syllable: '서', hanja: ['瑞', '瑞'], reason: 'a' }, { syllable: '린', hanja: ['璘'], reason: 'b' }, { syllable: '하', hanja: ['夏'], reason: 'c' },
  ] }, offered);
  expect(p).toContain('중복 한자: 서 瑞');
  expect(p).toContain('입력에 없는 음절: 하');
});
