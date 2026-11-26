import type { Element } from '../types.js';
import { ELEMENTS } from '../types.js';
import { decompose, syllables } from './hangul.js';

export interface EumOptions { iVowel: '土' | 'none'; ieungFinal: '水' | '木' }
export const DEFAULT_EUM: EumOptions = { iVowel: '土', ieungFinal: '水' };

/** 해례본 자음 오행 (이재승·김만태 2017a p.494, 이재승 2024 표3) */
const CONS: Record<string, Element> = {
  ㄱ: '木', ㅋ: '木', ㄲ: '木', ㄴ: '火', ㄷ: '火', ㄹ: '火', ㅌ: '火', ㄸ: '火', ㅁ: '土', ㅂ: '土', ㅍ: '土', ㅃ: '土',
  ㅅ: '金', ㅈ: '金', ㅊ: '金', ㅆ: '金', ㅉ: '金', ㅇ: '水', ㅎ: '水',
};
const JONG_REP: Record<string, string> = { ㄳ: 'ㄱ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㄺ: 'ㄱ', ㄻ: 'ㅁ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㄿ: 'ㅂ', ㅀ: 'ㄹ', ㅄ: 'ㅂ' };
const VOWEL: Record<string, Element | 'I'> = {
  ㅏ: '木', ㅐ: '木', ㅕ: '木', ㅖ: '木', ㅜ: '火', ㅛ: '火', ㅟ: '火', ㅡ: '土', ㅣ: 'I', ㅓ: '金', ㅔ: '金', ㅑ: '金', ㅒ: '金', ㅗ: '水', ㅠ: '水', ㅚ: '水',
};
const SPLIT: Record<string, [string, string]> = { ㅘ: ['ㅗ', 'ㅏ'], ㅙ: ['ㅗ', 'ㅐ'], ㅝ: ['ㅜ', 'ㅓ'], ㅞ: ['ㅜ', 'ㅔ'], ㅢ: ['ㅡ', 'ㅣ'] };

/** 초성 30·중성 40·종성 30, 받침 없으면 초성 60 (2017a p.494–495) */
export function eumScore(fullName: string, opt: EumOptions = DEFAULT_EUM): Record<Element, number> {
  const out = Object.fromEntries(ELEMENTS.map(e => [e, 0])) as Record<Element, number>;
  for (const s of syllables(fullName)) {
    const { cho, jung, jong } = decompose(s);
    const cons: [Element, number][] = [];
    const j = JONG_REP[jong] ?? jong;
    if (j) {
      cons.push([CONS[cho], 30]);
      cons.push([j === 'ㅇ' ? opt.ieungFinal : CONS[j], 30]);
    } else cons.push([CONS[cho], 60]);
    const vowels: [string, number][] = SPLIT[jung] ? [[SPLIT[jung][0], 20], [SPLIT[jung][1], 20]] : [[jung, 40]];
    for (const [v, w] of vowels) {
      const el = VOWEL[v];
      if (el === 'I') {
        if (opt.iVowel === '土') out['土'] += w;
        else for (const c of cons) c[1] += w / cons.length;
      } else out[el] += w;
    }
    for (const [el, w] of cons) out[el] += w;
  }
  return out;
}
