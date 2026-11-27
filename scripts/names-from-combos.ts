/*
 * 통계 음절을 조합해 "어디서도 상위 20위에 든 적 없는" 이름 후보와 출처를 만든다.
 * usage: tsx scripts/names-from-combos.ts <F|M> <limit> <out-names.txt> <out-sources.json>
 */
import { writeFileSync } from 'node:fs';
import { comboCandidates } from '../src/data/syllable-combos.js';
import type { Sex } from '../src/data/name-ranks.js';

const [sex, limitArg, outNames, outSources] = process.argv.slice(2);
if (sex !== 'F' && sex !== 'M') throw new Error('usage: <F|M> <limit> <out-names.txt> <out-sources.json>');
const kid = sex === 'F' ? '여아' : '남아';
const list = comboCandidates(sex as Sex, { limit: Number(limitArg) });
const sources = Object.fromEntries(list.map(c => [c.name,
  `음절 조합: '${c.first}'(${kid} 이름 첫 글자 ${c.firstCount.toLocaleString('ko-KR')}건) + '${c.last}'(끝 글자 ${c.lastCount.toLocaleString('ko-KR')}건), 자연스러움 ${c.naturalness}, 여아 쪽 비율 ${Math.round(c.femaleShare * 100)}%. 전국·시도별 상위 20위 기록 없음`]));
writeFileSync(outNames, list.map(c => c.name).join('\n') + '\n');
writeFileSync(outSources, JSON.stringify(sources, null, 1));
console.log(`${list.length} names: ${list.map(c => c.name).join(' ')}`);
