import { expect, test } from 'vitest';
import { loadLocalIndex, localSenses } from '../src/name/dict-local.js';

const idx = loadLocalIndex('tests/fixtures/opendict-mini.json')!;

test('로컬 색인의 행을 사전 캐시와 같은 Sense 형식으로 바꾼다(일반어·전문 분야 없음만 들어 있음)', () => {
  expect(localSenses(idx, '이유서')).toEqual([{ word: '이유-서', pos: '명사', type: '일반어', cat: null, origin: '理由書', definition: '이유를 적은 문서',
    link: 'http://opendict.korean.go.kr/dictionary/view?sense_no=1002' }]);
});
test('색인에 없는 단어는 빈 목록(색인은 전체 사전이라 "조회함, 단어 아님")', () => {
  expect(localSenses(idx, '서린')).toEqual([]);
});
test('색인 파일이 없으면 null', () => {
  expect(loadLocalIndex('tests/fixtures/none.json')).toBeNull();
});
