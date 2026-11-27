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
