import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple, reasonParagraph } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

// 리포트 간소화: 같은 말을 되풀이하거나 내부 계산 흔적을 보여 주는 줄을 없앤다
const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const r = runPipeline({ ...sample, gender: '여', wish: '지혜롭고 따뜻한', namerGrades: { 서온: { grade: '상', score: 80, reason: '따뜻하고 세련된 요즘 이름' } },
  options: { namer: { mode: 'blend', weight: 0.6, minScore: 72 } },
  candidates: [{ hangul: '서온', hanja: '瑞溫', source: "음절 조합: '서'(이름 첫 글자 55,386건) + '온'(끝 글자 435건)", hanjaNote: { meaning: '상서롭고 따뜻함', reason: '따뜻함을 분명히 담았다', wishFit: 4 } }] });
const h = renderSimple(r);
const text = h.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'");

test('후보 출처 가운데 음절 조합 건수는 카드에 싣지 않는다(통계 근거 출처는 그대로)', () => expect(text).not.toContain('음절 조합'));
test('작명가(AI) 의견은 한 줄: 이름다움 이유 + 두 글자 합친 뜻 + 원하는 뜻 맞음', () => {
  expect(text).toMatch(/작명가 의견: 따뜻하고 세련된 요즘 이름\. 두 글자를 합치면 '상서롭고 따뜻함', 원하는 뜻과 맞음 4\/5\./);
  expect(text).not.toContain('따뜻함을 분명히 담았다');
  expect(text).not.toContain('80점');
});
test('추천 이유 단락은 글자 뜻 목록을 되풀이하지 않는다', () => expect(reasonParagraph(r.candidates[0], r)).not.toMatch(/^이름 글자의 뜻은/));
test('점수는 소수 한 자리', () => expect(h).not.toMatch(/\d+\.\d{3,}/));
test('상위 20위에 든 적 없는 이름은 카드마다 순위 줄을 반복하지 않고 한 번만 적는다', () => {
  expect(text).not.toContain('전국 순위');
  expect(text).toContain('상위 20위에 든 적 없는 이름');
});
test('획수(참고)는 순위에 넣지 않으니 살펴볼 점·고치려면에 싣지 않는다(항목별 평가에만)', () => {
  expect(text).not.toMatch(/살펴볼 점[^<]*획수/);
  expect(text).toContain('항목별 평가');
});
test('고치려면 문장은 짧게', () => expect(text).not.toContain('넣어 본 조합 중에는 대안이 없어'));

// 사용자에게 의미 있는 것만: 살펴볼 점은 구체적인 문장, 고치려면은 생각해 둔 이름에만, 다른 한자는 뜻과 함께
const r2 = runPipeline({ ...sample, gender: '여', avoid: [{ hangul: '시은', relation: 'peer' }], candidates: [
  { hangul: '서이', hanja: '書理', hanjaNote: { meaning: '글과 이치에 밝음', reason: 'r' } },
  { hangul: '서이', hanja: '瑞理', hanjaNote: { meaning: '상서롭고 이치에 밝음', reason: 'r' } },
  { hangul: '세은', hanja: '世銀', mine: true }] });
const t2 = renderSimple(r2).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
test('살펴볼 점은 태그가 아니라 무엇이 문제인지 적은 문장', () => {
  expect(t2).toMatch(/살펴볼 점: '서이'와 소리가 같은 단어\(西夷/);
  expect(t2).not.toContain('성과 부딪침');
  expect(t2).not.toContain('기운 불분명');
});
test('고치려면은 생각해 둔 이름에만', () => {
  const blocks = t2.split(/전체 \d+위/);
  expect(blocks.filter(b => b.includes('고치려면')).every(b => b.includes('생각해 둔 이름'))).toBe(true);
});
test('같은 이름의 다른 한자는 순위 대신 두 글자 뜻과 함께', () => {
  expect(t2).toMatch(/다른 한자: (書理\(글과 이치에 밝음\)|瑞理\(상서롭고 이치에 밝음\))/);
  expect(t2).not.toMatch(/(書理|瑞理)\(\d+위\)/);
});
