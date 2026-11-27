import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { Element, InmyeongEntry, RadicalEntry, UnihanEntry } from '../types.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const dataPath = (f: string) => join(ROOT, 'data', f);

export function parseCsv(text: string): Record<string, string>[] {
  const s = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

let inm: Map<string, InmyeongEntry> | undefined;
export function loadInmyeong(): Map<string, InmyeongEntry> {
  if (inm) return inm;
  inm = new Map();
  for (const r of parseCsv(readFileSync(dataPath('inmyeong_hanja.csv'), 'utf8'))) {
    inm.set(r.hanja, { hanja: r.hanja, readings: r.readings.split(',').filter(Boolean), status: r.status as InmyeongEntry['status'], meaning: r.court_meaning ?? '' });
  }
  return inm;
}

let rad: Map<number, RadicalEntry> | undefined;
export function loadRadicals(): Map<number, RadicalEntry> {
  if (rad) return rad;
  rad = new Map();
  for (const r of parseCsv(readFileSync(dataPath('radical_ohaeng_214.csv'), 'utf8'))) {
    const no = Number(r.kangxi_no);
    rad.set(no, { no, ohaeng: r.ohaeng.split('/').filter(Boolean) as Element[], strength: r.strength, status: r.status });
  }
  return rad;
}

let uni: Map<string, UnihanEntry> | undefined;
export function loadUnihan(): Map<string, UnihanEntry> {
  if (uni) return uni;
  const obj = JSON.parse(readFileSync(dataPath('unihan_min.json'), 'utf8')) as Record<string, UnihanEntry>;
  uni = new Map(Object.entries(obj));
  return uni;
}
