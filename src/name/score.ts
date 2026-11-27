import type { Branch, Element, Role, YongsinSet } from '../types.js';
import { ELEMENTS } from '../types.js';
import { eumScore, DEFAULT_EUM, type EumOptions } from './eumohaeng.js';
import { jawonOf } from './jawon.js';
import { relation } from '../saju/elements.js';

/** 역할 가중치 (설계 7.2, 해석값) */
export const ROLE_W: Record<Role, number> = { 용신: 1.0, 희신: 0.7, 길신: 0.4, 한신: 0, 구신: -0.5, 기신: -1.0 };
export interface BScore { setId: string; eum: number; ja: number; bae: number; total: number }
const r2 = (x: number) => Math.round(x * 100) / 100 + 0;

/** 기준 B (설계 7.7, 해석값): total = 0.4·eum + 0.4·ja + 0.2·bae */
export function scoreB(fullHangul: string, surnameHanja: string[], givenHanja: string[], set: YongsinSet,
  ctx: { urgent: boolean; goodBranches: Branch[]; eum?: EumOptions }): BScore {
  const es = eumScore(fullHangul, ctx.eum ?? DEFAULT_EUM);
  const sumE = ELEMENTS.reduce((a, e) => a + es[e], 0);
  const eum = sumE ? ELEMENTS.reduce((a, e) => a + es[e] * ROLE_W[set.roles[e]], 0) / sumE * 100 : 0;
  const given = givenHanja.map(jawonOf);
  const ja = given.length ? given.reduce((a, j) => {
    let v = j.el ? ROLE_W[set.roles[j.el]] * j.weight : 0;
    if (ctx.goodBranches.includes(j.char as Branch)) v = Math.min(1, v + 0.4);
    return a + v;
  }, 0) / given.length * 100 : 0;
  const els: (Element | null)[] = [...surnameHanja.map(h => jawonOf(h).el), ...given.map(j => j.el)];
  const sIdx = surnameHanja.length - 1;
  const pairs: number[] = [];
  for (let i = 0; i + 1 < els.length; i++) {
    const [a, b] = [els[i], els[i + 1]];
    if (!a || !b) { pairs.push(0); continue; }
    const rel = relation(a, b);
    let v = rel === 'gen' ? 1 : rel === 'same' ? 0 : -1;
    if (v === -1 && ctx.urgent && i === sIdx) v = 0; // 2017a 원칙 5
    pairs.push(v);
  }
  const bae = pairs.length ? pairs.reduce((a, b) => a + b, 0) / pairs.length * 100 : 0;
  return { setId: set.id, eum: r2(eum), ja: r2(ja), bae: r2(bae), total: r2(0.4 * eum + 0.4 * ja + 0.2 * bae) };
}

export function rank(cands: { id: string; scores: BScore[]; warnCount?: number; bonus?: number; blend?: { weight: number; score: number } }[]): { id: string; key: number; mean: number; followsSet: string }[] {
  return cands.map(c => {
    const t = c.scores.map(s => s.total);
    const best = c.scores.reduce((a, b) => (b.total > a.total ? b : a));
    const b = c.bonus ?? 0;
    const mix = (x: number) => (c.blend ? (1 - c.blend.weight) * x + c.blend.weight * c.blend.score : x) + b;
    return { id: c.id, key: mix(Math.min(...t)), mean: r2(mix(t.reduce((a, b) => a + b, 0) / t.length)), followsSet: best.setId, warn: c.warnCount ?? 0 };
  }).sort((a, b) => b.key - a.key || b.mean - a.mean || a.warn - b.warn || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ warn: _w, ...x }) => x);
}
