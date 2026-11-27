import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple, plainPros, plainCons, neededElements, shortlist, reasonParagraph, cautionTags } from '../src/report/simple.js';
import type { NamingInput } from '../src/types.js';

const sample = JSON.parse(readFileSync('tests/fixtures/input-sample.json', 'utf8')) as NamingInput;
const r = runPipeline(sample);
const html = renderSimple(r);

test('필요한 기운: 모든 해석에서 용신·희신인 오행 우선', () => {
  const n = neededElements(r);
  expect(n.common.length + n.some.length).toBeGreaterThan(0);
});
test('1위 이름이 맨 앞 추천에 나옴', () => {
  const first = r.candidates.find(c => c.rank?.position === 1)!;
  expect(html.indexOf(first.input.hanja)).toBeLessThan(html.indexOf('생각해 두신 이름') < 0 ? Infinity : html.indexOf('생각해 두신 이름'));
  expect(html).toContain(first.input.hanja);
});
test('쉬운 말: 전문 용어 대신 풀어 쓴 표현', () => {
  expect(html).toContain('필요한 기운');
  expect(html).not.toMatch(/용희신|자원오행|음오행/);
});
test('AI 표시: 뜻 풀이에만', () => {
  const r2 = runPipeline({ ...sample, meaningNotes: [{ candidateId: '서준/瑞俊', text: '상서로운 뛰어난 사람' }] });
  expect(renderSimple(r2)).toContain('AI 작성');
});
test('주의할 점: 발음 유사·뜻 경고를 평이한 문장으로', () => {
  const r3 = runPipeline({ ...sample, avoid: [{ hangul: '시은', relation: 'peer' }], candidates: [{ hangul: '세은', hanja: '世珢' }] });
  const cons = plainCons(r3.candidates[0], r3);
  expect(cons.some(x => x.includes('시은'))).toBe(true);
  expect(cons.some(x => x.includes('珢'))).toBe(true);
});
test('좋은 점은 데이터에서만 만든 문장', () => {
  const c = r.candidates.find(x => x.rank)!;
  for (const s of plainPros(c, r)) expect(s).not.toMatch(/완벽|최고|훌륭|아름다운/);
});
test('전원 탈락이어도 생성', () => {
  const r4 = runPipeline({ ...sample, candidates: [{ hangul: '가나', hanja: '𠀀𠀀' }] });
  expect(renderSimple(r4)).toContain('검사를 통과한 이름이 없습니다');
});
test('이스케이프와 템플릿 상투 표현 없음', () => {
  const h = renderSimple(runPipeline({ ...sample, candidates: [{ hangul: '가나', hanja: '<s>' }] }));
  expect(h).not.toContain('<s>');
  expect(html).not.toContain(' · ');
});

// ── 작명소 결과지 형식 반영 ──
const many = runPipeline({ ...sample, avoid: [{ hangul: '시은', relation: 'peer' }], candidates: [
  { hangul: '세은', hanja: '世銀' }, { hangul: '세은', hanja: '世珢' }, { hangul: '서준', hanja: '瑞俊' }, { hangul: '하윤', hanja: '夏昀' },
  { hangul: '수민', hanja: '洙旼' }, { hangul: '도윤', hanja: '道潤' }, { hangul: '서아', hanja: '瑞峨' }, { hangul: '주원', hanja: '柱元' },
] });
const manyHtml = renderSimple(many);
test('추천은 한글 이름당 하나, 최대 5개', () => {
  const picks = shortlist(many);
  expect(picks.length).toBeLessThanOrEqual(5);
  expect(new Set(picks.map(p => p.best.input.hangul)).size).toBe(picks.length);
  const se = picks.find(p => p.best.input.hangul === '세은');
  if (se) expect(se.others.map(o => o.input.hanja)).toContain(se.best.input.hanja === '世銀' ? '世珢' : '世銀');
});
test('추천 이유는 문장 단락', () => {
  const c = many.candidates.find(x => x.rank?.position === 1)!;
  const s = reasonParagraph(c, many);
  expect(s.length).toBeGreaterThan(20);
  expect(s).toMatch(/다\.$/);
});
test('살펴볼 점은 짧은 표시', () => {
  const c = many.candidates.find(x => x.id === '세은/世珢')!;
  const tags = cautionTags(c, many);
  expect(tags).toContain("'시은'과 비슷");
  expect(tags).toContain('뜻 주의');
  expect(tags.every(t => t.length <= 12)).toBe(true);
});
test('인쇄용: 접는 칸 없음, A4 설정, PDF 버튼', () => {
  expect(manyHtml).not.toContain('<details');
  expect(manyHtml).toContain('@page');
  expect(manyHtml).toContain('window.print()');
});
test('전체 후보 표는 기본으로 빼고, 옵션으로만 보임', () => {
  expect(manyHtml).not.toContain('넣어 본 이름 전체');
  expect(renderSimple(many, { showAll: true })).toContain('넣어 본 이름 전체');
});
test('후보 출처를 리포트에 표시', () => {
  const rr = runPipeline({ ...sample, candidates: [{ hangul: '세인', hanja: '世璘', source: '대법원 통계: 2026년 제주특별자치도 4위' }] });
  expect(renderSimple(rr)).toContain('대법원 통계: 2026년 제주특별자치도 4위');
});
test('시도별 순위 근거를 인기도에 표시', () => {
  const rr = runPipeline({ ...sample, gender: '여', region: '서울', candidates: [{ hangul: '이솔', hanja: '利率' }] });
  const html = renderSimple(rr);
  expect(html).toContain('18개 시도에서 상위 20위에 30번');
  expect(html).toContain('2026년 제주특별자치도 4위');
  expect(html).toContain('서울특별시');
});

test('작명가가 고른 한자 쌍의 합친 뜻을 카드에 보여 준다(고른 이유는 싣지 않음)', () => {
  const r2 = runPipeline({ ...sample, candidates: [{ hangul: '서준', hanja: '瑞俊', hanjaNote: { meaning: '상서롭고 뛰어난 사람', reason: '두 글자 뜻이 밝게 이어진다' } }] });
  const h = renderSimple(r2);
  expect(h).toContain('두 글자를 합치면 &#39;상서롭고 뛰어난 사람&#39;');
  expect(h).not.toContain('두 글자 뜻이 밝게 이어진다');
});

test('같은 소리 단어 주의도 문장으로 끝난다', () => {
  const c = { check: { warnings: [{ code: 'DICT_WORD', message: "'하윤'와 소리가 같은 단어: 河潤 강물이 땅을 윤택하게 한다는 뜻으…", source: 'x' }] }, jawon: [] } as any;
  const s = plainCons(c, r)[0];
  expect(s).toBe("'하윤'과 소리가 같은 단어(河潤 강물이 땅을 윤택하게 한다는 뜻으…, 국립국어원 우리말샘)가 사전에 있습니다.");
});
