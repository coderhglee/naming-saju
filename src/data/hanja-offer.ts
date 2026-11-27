/** 음절별 한자 후보(로직): 인명용·KS X 1001 수록·뜻 경고/흉자 아님, 모든 용신 해석에서의 (역할 가중치 × 강약) 최솟값 순 */
import { execFileSync } from 'node:child_process';
import { dataPath, loadInmyeong } from './load.js';
import { jawonOf } from '../name/jawon.js';
import { meaningOf, meaningWarnings } from '../name/meaning.js';
import { BAD_CHARS } from '../name/checks.js';
import { ROLE_W } from '../name/score.js';
import type { Element, YongsinSet } from '../types.js';

let ksx: Set<string> | null = null;
function ksxSet(): Set<string> {
  if (ksx) return ksx;
  ksx = new Set();
  const readings = execFileSync('unzip', ['-p', dataPath('raw/Unihan.zip'), 'Unihan_Readings.txt'], { maxBuffer: 64 << 20 }).toString('utf8');
  for (const line of readings.split('\n')) {
    if (!line.includes('\tkHangul\t')) continue;
    const [cp, , v] = line.split('\t');
    if (v.split(' ').some(tok => /:[^ ]*0/.test(tok))) ksx.add(String.fromCodePoint(parseInt(cp.slice(2), 16)));
  }
  return ksx;
}

export const charFit = (ch: string, sets: YongsinSet[]) => {
  const j = jawonOf(ch);
  if (!j.el) return -Infinity;
  return Math.min(...sets.map(s => ROLE_W[s.roles[j.el!]] * j.weight));
};

export interface HanjaOption { hanja: string; meaning: string; element: Element; fit: number }
export function offerHanja(syl: string, sets: YongsinSet[], k: number): HanjaOption[] {
  const ks = ksxSet();
  return [...loadInmyeong().values()]
    .filter(e => e.status === 'ok' && e.readings.includes(syl) && ks.has(e.hanja) && !BAD_CHARS.includes(e.hanja) && meaningWarnings(e.hanja).length === 0)
    .map(e => ({ hanja: e.hanja, meaning: meaningOf(e.hanja), element: jawonOf(e.hanja).el as Element, fit: charFit(e.hanja, sets) }))
    .filter(x => x.fit > -Infinity)
    .sort((a, b) => b.fit - a.fit || a.hanja.codePointAt(0)! - b.hanja.codePointAt(0)!)
    .slice(0, k)
    .map(x => ({ ...x, fit: Math.round(x.fit * 100) / 100 }));
}
