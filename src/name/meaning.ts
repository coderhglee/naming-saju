import type { Note } from '../types.js';
import { loadInmyeong } from '../data/load.js';

/** 법원 사전 뜻에서 "음 : " 머리말을 뗀다. 예) "세 : 인간(세)" → "인간(세)" */
export function meaningOf(ch: string): string {
  const m = loadInmyeong().get(ch)?.meaning ?? '';
  return m.split(' / ').map(x => x.replace(/^[^:]*:\s*/, '').trim()).filter(Boolean).join(' / ');
}

/** 부정적인 부수 뜻 키워드 (해석값, 탈락 없이 경고만) */
export const NEGATIVE_MEANING = [
  '부르터', '흔적', '흠', '병들', '앓', '죽을', '죽일', '죽음', '시체', '다툴', '싸울', '근심', '슬플', '슬퍼할', '가난할',
  '어리석', '저주', '망할', '도둑', '거짓', '상할', '아플', '더러울', '미칠', '원망', '재앙', '흉할', '벙어리', '귀신',
  '눈물', '괴로울', '천할', '음란', '속일', '잃을', '외로울', '배반', '성낼', '게으를', '이지러질', '막힐', '추할', '허물', '파묻힐', '인색', '무덤',
];

export function meaningWarnings(ch: string): Note[] {
  const m = meaningOf(ch);
  const hit = NEGATIVE_MEANING.filter(k => m.includes(k));
  return hit.length
    ? [{ code: 'MEANING_NEGATIVE', message: `${ch}: 사전 뜻에 부정적인 풀이가 있음(${hit.join(', ')}) — "${m}"`, source: '대법원 인명용 한자 조회 뜻 + 부정 키워드 목록', interpretive: true }]
    : [];
}
