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
  // 2026-11-27 시뮬레이션 블라인드 심사에서 이름으로 부적합했던 뜻
  '썩을', '굶주릴', '오염', '진흙', '짓밟을', '멸할', '절뚝발', '속될', '도깨비불',
];
/** 대표 뜻(첫 풀이)일 때만 경고하는 뜻(사물·동작, 그리고 濬 '깊을 빼앗을'처럼 뒤 풀이로 흔히 붙는 뜻). 雪(눈 흴 씻을)처럼 뒤 풀이에만 있으면 넘어간다. 정확히 같을 때만. */
export const OBJECT_FIRST_MEANING = ['빼앗을', '씻을', '일', '땀', '아귀', '감', '기름', '이끼', '힘줄', '숫돌', '진터', '나팔', '질나팔', '새집', '토란', '빚', '비녀', '호미'];

export function meaningWarnings(ch: string): Note[] {
  const m = meaningOf(ch);
  const first = m.split(' / ')[0].split(' ')[0].replace(/\(.*$/, '');
  const hit = [...NEGATIVE_MEANING.filter(k => m.includes(k)), ...OBJECT_FIRST_MEANING.filter(k => k === first)];
  return hit.length
    ? [{ code: 'MEANING_NEGATIVE', message: `${ch}: 사전 뜻에 부정적인 풀이가 있음(${hit.join(', ')}) — "${m}"`, source: '대법원 인명용 한자 조회 뜻 + 부정 키워드 목록', interpretive: true }]
    : [];
}
