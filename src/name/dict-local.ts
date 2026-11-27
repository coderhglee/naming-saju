/*
 * 우리말샘 전체 데이터에서 만든 로컬 색인(data/opendict_everyday.json, scripts/build-opendict-index.py).
 * 이름 검사에 쓰는 뜻(범주 '일반어', 전문 분야 없음, 어미·접사 제외, 한글 2~4글자 표제어)만 담는다.
 * 행: [표제어(원래 표기), 품사, 원어, 뜻풀이 첫 문장(앞 30자), 뜻 번호]
 */
import { existsSync, readFileSync } from 'node:fs';
import type { Sense } from './dict.js';

export interface LocalIndex { source: string; version: string; entries: Record<string, [string, string | null, string | null, string, number][]> }

export function loadLocalIndex(path: string): LocalIndex | null {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as LocalIndex : null;
}

export const localSenses = (idx: LocalIndex, word: string): Sense[] =>
  (idx.entries[word] ?? []).map(([w, pos, origin, def, code]) => ({ word: w, pos, type: '일반어', cat: null, origin, definition: def,
    link: `http://opendict.korean.go.kr/dictionary/view?sense_no=${code}` }));
