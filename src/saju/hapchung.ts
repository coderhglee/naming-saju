import type { Branch, Element, Pillars, Stem } from '../types.js';
import { quantify, stageOf, type PosKey, type Quant } from './quantify.js';

const CG: [Stem, Stem, Element][] = [['甲', '己', '土'], ['乙', '庚', '金'], ['丙', '辛', '水'], ['丁', '壬', '木'], ['戊', '癸', '火']];
const SAMHAP: [Branch[], Element][] = [[['申', '子', '辰'], '水'], [['亥', '卯', '未'], '木'], [['寅', '午', '戌'], '火'], [['巳', '酉', '丑'], '金']];
const BANGHAP: [Branch[], Element][] = [[['寅', '卯', '辰'], '木'], [['巳', '午', '未'], '火'], [['申', '酉', '戌'], '金'], [['亥', '子', '丑'], '水']];
const YUKHAP: [Branch, Branch][] = [['子', '丑'], ['寅', '亥'], ['卯', '戌'], ['辰', '酉'], ['巳', '申'], ['午', '未']];
const CHUNG: [Branch, Branch][] = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];

export interface HapChung {
  cheonganHap: [Stem, Stem, Element][]; samhap: { branches: Branch[]; el: Element }[]; banghap: { branches: Branch[]; el: Element }[];
  yukhap: [Branch, Branch][]; chung: [Branch, Branch][];
}
const stemsOf = (p: Pillars) => [p.year.stem, p.month.stem, p.day.stem, p.hour.stem];
const branchesOf = (p: Pillars) => [p.year.branch, p.month.branch, p.day.branch, p.hour.branch];
const pairs = <T>(xs: T[]) => xs.flatMap((a, i) => xs.slice(i + 1).map(b => [a, b] as [T, T]));

export function detectHapChung(p: Pillars): HapChung {
  const st = stemsOf(p), br = branchesOf(p);
  const has = (a: Branch, b: Branch, x: Branch, y: Branch) => (a === x && b === y) || (a === y && b === x);
  return {
    cheonganHap: pairs(st).flatMap(([a, b]) => CG.filter(([x, y]) => (a === x && b === y) || (a === y && b === x)).map(([x, y, e]) => [x, y, e] as [Stem, Stem, Element])),
    samhap: SAMHAP.filter(([bs]) => bs.every(b => br.includes(b))).map(([branches, el]) => ({ branches, el })),
    banghap: BANGHAP.filter(([bs]) => bs.every(b => br.includes(b))).map(([branches, el]) => ({ branches, el })),
    yukhap: pairs(br).flatMap(([a, b]) => YUKHAP.filter(([x, y]) => has(a, b, x, y))),
    chung: pairs(br).flatMap(([a, b]) => CHUNG.filter(([x, y]) => has(a, b, x, y))),
  };
}

/** 완성된 삼합·방합의 지지를 국 오행으로 바꿔 다시 계량 (설계 7.3) */
export function sensitivity(p: Pillars): { changed: boolean; altQuant?: Quant; guk?: Element } {
  const h = detectHapChung(p);
  const guk = [...h.samhap, ...h.banghap][0];
  if (!guk) return { changed: false };
  const keys: [PosKey, Branch][] = [['yb', p.year.branch], ['mb', p.month.branch], ['db', p.day.branch], ['hb', p.hour.branch]];
  const override: Partial<Record<PosKey, Element>> = {};
  for (const [k, b] of keys) if (guk.branches.includes(b)) override[k] = guk.el;
  const altQuant = quantify(p, override);
  return { changed: altQuant.stage !== stageOf(quantify(p).support), altQuant, guk: guk.el };
}
