import type { Element } from '../types.js';
import { loadUnihan } from '../data/load.js';
import { decompose, syllables } from './hangul.js';
import { relation, generates } from '../saju/elements.js';

/** 강희 부수 번호 → 부수 원형 획수 (1획 1–6, 2획 7–29, …, 17획 214) */
const RANGES: [number, number][] = [[1, 6], [7, 29], [30, 60], [61, 94], [95, 117], [118, 146], [147, 166], [167, 175], [176, 186], [187, 194], [195, 200], [201, 204], [205, 208], [209, 210], [211, 211], [212, 213], [214, 214]];
export function radicalStrokes(no: number): number { return RANGES.findIndex(([a, b]) => no >= a && no <= b) + 1; }

/** 원획 = 부수 원형 획수 + 나머지 획수 (Unihan kRSUnicode) */
export function wonhoek(ch: string): number | null {
  const u = loadUnihan().get(ch);
  return u ? radicalStrokes(u.radical) + u.residual : null;
}

export interface Sagyeok { won: number; hyeong: number; i: number; jeong: number }
export const reduce81 = (n: number) => { let x = n; while (x > 81) x -= 80; return x; };
/** 4격: 성은 합쳐 하나로. 외자는 가상수 1 (설계 9장, 해석값) */
export function sagyeok(surname: number[], given: number[]): Sagyeok {
  const S = surname.reduce((a, b) => a + b, 0);
  const G = given.reduce((a, b) => a + b, 0);
  const first = given[0], last = given.length > 1 ? given[given.length - 1] : 1;
  const won = given.length > 1 ? G : G + 1;
  return { won: reduce81(won), hyeong: reduce81(S + first), i: reduce81(S + last), jeong: reduce81(S + G) };
}
const GILSU = new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81]);
export const isGilsu = (n: number) => GILSU.has(n);
export function suriElement(n: number): Element { return (['水', '木', '木', '火', '火', '土', '土', '金', '金', '水'] as Element[])[n % 10]; }

/** 다수설(운해본) 초성 오행 */
const DASU: Record<string, Element> = { ㄱ: '木', ㅋ: '木', ㄲ: '木', ㄴ: '火', ㄷ: '火', ㄹ: '火', ㅌ: '火', ㄸ: '火', ㅇ: '土', ㅎ: '土', ㅅ: '金', ㅈ: '金', ㅊ: '金', ㅆ: '金', ㅉ: '金', ㅁ: '水', ㅂ: '水', ㅍ: '水', ㅃ: '水' };

/** 초성 배열 길흉 (lee2017a_rules.md 1절) */
export function choseongPattern(fullHangul: string): '길' | '흉' | '중립' {
  const e = syllables(fullHangul).map(s => DASU[decompose(s).cho]);
  for (let i = 0; i + 1 < e.length; i++) if (relation(e[i], e[i + 1]) === 'ctl') return '흉';
  if (e.every(x => x === e[0])) return '중립';
  if (e.length !== 3) return '길';
  const [a, b, c] = e; const g = generates;
  const gil =
    (g(a) === b && g(b) === c) || (g(c) === b && g(b) === a) ||         // 순방향·역방향 상생
    (g(b) === a && g(b) === c) || (g(a) === b && g(c) === b) ||         // 가운데→양끝, 양끝→가운데
    (g(a) === b && b === c) || (a === b && g(b) === c) ||               // 火土土, 火火土
    (g(c) === b && a === b) || (b === c && g(b) === a);                 // 위 두 형태의 역순
  return gil ? '길' : '중립';
}

export function dolimFeasible(surname: string[], dolim: { pos: 'middle' | 'last'; hanja: string }): boolean {
  const s = surname.map(wonhoek), d = wonhoek(dolim.hanja);
  if (s.some(x => x === null) || d === null) return true;
  for (let x = 1; x <= 30; x++) {
    const sg = sagyeok(s as number[], dolim.pos === 'middle' ? [d, x] : [x, d]);
    if ([sg.won, sg.hyeong, sg.i, sg.jeong].every(isGilsu)) return true;
  }
  return false;
}

export interface CriteriaA { strokes: { surname: number[]; given: number[] }; sagyeok: Sagyeok; gil: Record<keyof Sagyeok, boolean>; suri: Record<keyof Sagyeok, Element>; allGil: boolean; choseong: '길' | '흉' | '중립'; good: boolean }
export function criteriaA(surname: string[], given: string[], fullHangul: string): CriteriaA | null {
  const s = surname.map(wonhoek), g = given.map(wonhoek);
  if ([...s, ...g].some(x => x === null)) return null;
  const sg = sagyeok(s as number[], g as number[]);
  const keys = ['won', 'hyeong', 'i', 'jeong'] as const;
  const gil = Object.fromEntries(keys.map(k => [k, isGilsu(sg[k])])) as Record<keyof Sagyeok, boolean>;
  const suri = Object.fromEntries(keys.map(k => [k, suriElement(sg[k])])) as Record<keyof Sagyeok, Element>;
  const allGil = keys.every(k => gil[k]);
  const choseong = choseongPattern(fullHangul);
  return { strokes: { surname: s as number[], given: g as number[] }, sagyeok: sg, gil, suri, allGil, choseong, good: allGil && choseong === '길' };
}
