import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runPipeline } from '../src/pipeline.js';
import { renderSimple, plainPros, plainCons, neededElements } from '../src/report/simple.js';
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
