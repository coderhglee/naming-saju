import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { runPipeline, stableStringify } from './pipeline.js';
import { renderHtml } from './report/html.js';
import type { NamingInput } from './types.js';

const [inPath, outHtml, flag, outJson] = process.argv.slice(2);
if (!inPath || !outHtml) { console.error('usage: tsx src/cli.ts <input.json> <out.html> [--json out.json]'); process.exit(2); }
const input = JSON.parse(readFileSync(inPath, 'utf8')) as NamingInput;
let r: ReturnType<typeof runPipeline>;
try { r = runPipeline(input); } catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }
mkdirSync(dirname(outHtml), { recursive: true });
writeFileSync(outHtml, renderHtml(r));
if (flag === '--json' && outJson) { mkdirSync(dirname(outJson), { recursive: true }); writeFileSync(outJson, stableStringify(r) + '\n'); }
console.log(`ok: ${r.candidates.filter(c => c.rank).length} ranked, ${r.candidates.filter(c => c.check.eliminated).length} eliminated → ${outHtml}`);
