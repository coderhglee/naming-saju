// Unihan.zip → data/unihan_min.json (인명용 한자만, kRSUnicode 첫 값 + kTotalStrokes 첫 값)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dataPath, loadInmyeong } from '../src/data/load.js';

const raw = dataPath('raw');
const zip = `${raw}/Unihan.zip`;
if (!existsSync(zip)) execFileSync('curl', ['-sSL', '-o', zip, 'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip']);
execFileSync('unzip', ['-oq', zip, 'Unihan_IRGSources.txt', '-d', raw]);
const want = new Set(loadInmyeong().keys());
const rs = new Map<string, [number, number]>(), tot = new Map<string, number>();
for (const line of readFileSync(`${raw}/Unihan_IRGSources.txt`, 'utf8').split('\n')) {
  if (!line.startsWith('U+')) continue;
  const [cp, key, val] = line.split('\t');
  const ch = String.fromCodePoint(parseInt(cp.slice(2), 16));
  if (!want.has(ch)) continue;
  if (key === 'kRSUnicode') {
    const [r, s] = val.split(' ')[0].replace(/'+/g, '').split('.');
    rs.set(ch, [Number(r), Number(s)]);
  } else if (key === 'kTotalStrokes') tot.set(ch, Number(val.split(' ')[0]));
}
const out: Record<string, { radical: number; residual: number; total: number }> = {};
for (const ch of [...rs.keys()].sort()) out[ch] = { radical: rs.get(ch)![0], residual: rs.get(ch)![1], total: tot.get(ch) ?? 0 };
writeFileSync(dataPath('unihan_min.json'), JSON.stringify(out));
console.log(`unihan_min.json: ${Object.keys(out).length} / ${want.size}`);
