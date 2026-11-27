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

import { validateHanjaPairs, pairsToCandidates } from '../src/llm/hanja.js';
const offered2 = { 서: ['瑞', '書'], 린: ['璘', '潾'], 온: ['溫', '瑥'] };

test('이름마다 제시한 한자로 만든 쌍 1~5개와 합친 뜻·이유가 있으면 통과', () => {
  const out = { names: [
    { name: '서린', pairs: [{ hanja: '瑞潾', meaning: '상서로운 맑은 물', reason: '뜻이 이어진다' }, { hanja: '書璘', meaning: '글과 옥빛', reason: '단정하다' }] },
    { name: '서온', pairs: [{ hanja: '瑞溫', meaning: '상서롭고 따뜻함', reason: '밝다' }] },
  ] };
  expect(validateHanjaPairs(out, ['서린', '서온'], offered2)).toEqual([]);
  expect(pairsToCandidates(out)).toEqual([
    { hangul: '서린', hanja: '瑞潾', hanjaNote: { meaning: '상서로운 맑은 물', reason: '뜻이 이어진다' } },
    { hangul: '서린', hanja: '書璘', hanjaNote: { meaning: '글과 옥빛', reason: '단정하다' } },
    { hangul: '서온', hanja: '瑞溫', hanjaNote: { meaning: '상서롭고 따뜻함', reason: '밝다' } },
  ]);
});

test('쌍 검증: 목록 밖 한자, 글자 수 불일치, 6쌍 이상, 같은 쌍 반복, 뜻 없음, 빠진 이름', () => {
  const p = validateHanjaPairs({ names: [
    { name: '서린', pairs: [{ hanja: '瑞麟', meaning: 'x', reason: 'x' }, { hanja: '瑞', meaning: 'x', reason: 'x' }] },
    { name: '서온', pairs: [1, 2, 3, 4, 5, 6].map(() => ({ hanja: '瑞溫', meaning: '', reason: 'x' })) },
    { name: '하린', pairs: [] },
  ] }, ['서린', '서온', '수린'], offered2);
  expect(p).toContain('목록 밖 한자: 서린 瑞麟 (린 麟)');
  expect(p).toContain('글자 수 불일치: 서린 瑞');
  expect(p).toContain('쌍 수 오류: 서온 6개');
  expect(p).toContain('같은 쌍 반복: 서온 瑞溫');
  expect(p).toContain('뜻·이유 없음: 서온 瑞溫');
  expect(p).toContain('입력에 없는 이름: 하린');
  expect(p).toContain('빠진 이름: 수린');
});

test('짝은 이름마다 5개까지 받는다', () => {
  const offered5 = { 서: ['瑞', '書', '舒'], 린: ['璘', '潾'] };
  const pairs = ['瑞潾', '瑞璘', '書潾', '書璘', '舒璘'].map(h => ({ hanja: h, meaning: 'm', reason: 'r' }));
  expect(validateHanjaPairs({ names: [{ name: '서린', pairs }] }, ['서린'], offered5)).toEqual([]);
});

import { mergePairRuns } from '../src/llm/hanja.js';
test('여러 번 고른 짝을 합친다: 합집합, 여러 번 나온 짝 먼저, 같으면 더 앞 순위 먼저, 뜻·이유는 처음 나온 것', () => {
  const p = (h: string, m = h) => ({ hanja: h, meaning: m, reason: 'r' });
  const m = mergePairRuns([
    { names: [{ name: '서이', pairs: [p('瑞怡', '첫회'), p('舒怡'), p('瑞珥')] }, { name: '해윤', pairs: [p('海潤')] }] },
    { names: [{ name: '서이', pairs: [p('瑞珥'), p('曙怡'), p('瑞怡', '둘째회')] }, { name: '해윤', pairs: [p('海玧'), p('海潤')] }] },
  ]);
  expect(m.names.find(x => x.name === '서이')!.pairs.map(x => x.hanja)).toEqual(['瑞怡', '瑞珥', '舒怡', '曙怡']);
  expect(m.names.find(x => x.name === '서이')!.pairs[0].meaning).toBe('첫회');
  expect(m.names.find(x => x.name === '해윤')!.pairs.map(x => x.hanja)).toEqual(['海潤', '海玧']);
});

import { filterByWish } from '../src/llm/hanja.js';
test('원하는 뜻이 있으면 짝마다 맞음 점수(1~5 정수)가 있어야 한다', () => {
  const out = { names: [{ name: '서린', pairs: [{ hanja: '瑞潾', meaning: 'm', reason: 'r', wishFit: 4 }, { hanja: '書璘', meaning: 'm', reason: 'r' }] }] };
  expect(validateHanjaPairs(out, ['서린'], offered2, { wish: true })).toContain('원하는 뜻 맞음 점수 오류: 서린 書璘');
  expect(validateHanjaPairs(out, ['서린'], offered2)).toEqual([]);
});
test('여러 번 고른 짝의 원하는 뜻 맞음 점수는 평균', () => {
  const m = mergePairRuns([
    { names: [{ name: '서린', pairs: [{ hanja: '瑞潾', meaning: 'a', reason: 'r', wishFit: 5 }] }] },
    { names: [{ name: '서린', pairs: [{ hanja: '瑞潾', meaning: 'b', reason: 'r', wishFit: 4 }] }] },
  ]);
  expect(m.names[0].pairs[0]).toMatchObject({ meaning: 'a', wishFit: 4.5 });
});
test('잘 맞는 짝(4 이상)이 있는 이름은 그 짝만 남기고, 없으면 모두 남긴다', () => {
  const p = (h: string, f: number) => ({ hanja: h, meaning: 'm', reason: 'r', wishFit: f });
  const f = filterByWish({ names: [{ name: '서린', pairs: [p('瑞潾', 5), p('書璘', 2), p('瑞璘', 4)] }, { name: '서온', pairs: [p('瑞溫', 3), p('書溫', 2)] }] });
  expect(f.names[0].pairs.map(x => x.hanja)).toEqual(['瑞潾', '瑞璘']);
  expect(f.names[1].pairs.map(x => x.hanja)).toEqual(['瑞溫', '書溫']);
  expect(pairsToCandidates(f)[0].hanjaNote).toMatchObject({ wishFit: 5 });
});

import { dropInvalidPairs } from '../src/llm/hanja.js';
test('잘못된 짝(목록 밖 한자·글자 수·뜻 없음)만 버리고, 짝이 하나도 안 남은 이름은 빠진 이름으로 돌린다', () => {
  const out = { names: [
    { name: '서린', pairs: [{ hanja: '秀璘', meaning: 'm', reason: 'r' }, { hanja: '瑞潾', meaning: 'm', reason: 'r' }] },
    { name: '서온', pairs: [{ hanja: '瑞', meaning: 'm', reason: 'r' }] },
  ] };
  const { out: clean, dropped } = dropInvalidPairs(out, ['서린', '서온'], offered2);
  expect(clean.names.find(x => x.name === '서린')!.pairs.map(p => p.hanja)).toEqual(['瑞潾']);
  expect(clean.names.some(x => x.name === '서온')).toBe(false);
  expect(dropped).toEqual(['서린 秀璘', '서온 瑞']);
  expect(validateHanjaPairs(clean, ['서린', '서온'], offered2)).toEqual(['빠진 이름: 서온']);
});
