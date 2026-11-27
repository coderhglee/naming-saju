import type { CandidateResult, Element, PipelineResult } from '../types.js';
import { ELEMENTS } from '../types.js';
import { jawonOf } from '../name/jawon.js';
import { relation } from '../saju/elements.js';
import { sajuWithName, axisGrades, fixSuggestions } from './extras.js';

/** 일반인용 해석 리포트. 모든 문장은 결과 데이터에서 템플릿으로 만들고, AI가 쓴 뜻 풀이에만 표시를 붙인다. */

const KO: Record<Element, string> = { 木: '나무', 火: '불', 土: '흙', 金: '금', 水: '물' };
const lab = (e: Element) => `${KO[e]}(${e})`;
const labs = (es: Element[]) => es.map(lab).join(', ');
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const josa = (w: string, a: string, b: string) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };

/** 모든 해석에서 용신·희신인 오행(common), 한 해석에서만 용신인 오행(some), 모든 해석에서 기신인 오행(avoid) */
export function neededElements(r: PipelineResult): { common: Element[]; some: Element[]; avoid: Element[] } {
  const good = (role: string) => role === '용신' || role === '희신';
  const common = ELEMENTS.filter(e => r.sets.length > 0 && r.sets.every(s => good(s.roles[e])));
  const some = ELEMENTS.filter(e => !common.includes(e) && r.sets.some(s => s.roles[e] === '용신'));
  const avoid = ELEMENTS.filter(e => r.sets.length > 0 && r.sets.every(s => s.roles[e] === '기신'));
  return { common, some, avoid };
}

export function plainPros(c: CandidateResult, r: PipelineResult): string[] {
  const n = neededElements(r);
  const goodEls = n.common.length ? n.common : n.some;
  const out: string[] = [];
  const total = ELEMENTS.reduce((a, e) => a + c.eum[e], 0);
  const share = total ? Math.round(goodEls.reduce((a, e) => a + c.eum[e], 0) / total * 100) : 0;
  if (share >= 30) out.push(`부를 때 소리의 ${share}%가 ${labs(goodEls)} 기운입니다.`);
  for (const e of goodEls) {
    const chars = c.jawon.filter(j => j.el === e && j.weight >= 0.4).map(j => j.char);
    if (chars.length) out.push(`${chars.join(', ')} 한자가 ${lab(e)} 기운입니다.`);
  }
  if (c.criteriaA?.good) out.push('획수 풀이(81수리)에서도 좋게 나옵니다.');
  const followed = c.scores.find(s => s.setId === c.rank?.followsSet);
  if (followed && followed.bae >= 50) out.push('성과 이름 한자의 기운이 차례로 서로 돕습니다.');
  return out;
}

export function plainCons(c: CandidateResult, r: PipelineResult): string[] {
  const n = neededElements(r);
  const out: string[] = [];
  // 생각해 둔 이름을 남긴 사유를 맨 앞에(리포트의 '생각해 둔 이름' 줄이 첫 항목을 보여 줌)
  for (const w of [...c.check.warnings].sort((a, b) => Number(b.code === 'MINE_KEPT') - Number(a.code === 'MINE_KEPT'))) {
    const q = w.message.match(/'([^']+)'/)?.[1] ?? '';
    const ch = w.message.split(':')[0];
    if (w.code === 'PEER_SIMILAR') out.push(`주변 이름 '${q}'${josa(q, '과', '와')} 소리가 비슷합니다.`);
    else if (w.code === 'ELDER_OVERLAP') out.push(`웃어른 '${q}'${josa(q, '과', '와')} 같은 글자가 들어갑니다.`);
    else if (w.code === 'MEANING_NEGATIVE') out.push(`${ch} 한자의 사전 풀이에 좋지 않은 뜻의 표현(${w.message.match(/있음\(([^)]+)\)/)?.[1] ?? ''})이 함께 있습니다.`);
    else if (w.code === 'COURT_NONSTANDARD') out.push(`${ch} 한자는 출생신고 전산 입력이 되는지 미리 확인해야 합니다.`);
    else if (w.code === 'DICT_WORD' || w.code === 'DICT_FULLNAME') out.push(`${w.code === 'DICT_FULLNAME' ? `성까지 붙인 '${q}'` : `'${q}'`}${josa(q, '과', '와')} 소리가 같은 단어(${w.message.slice(w.message.indexOf(': ') + 2)}, 국립국어원 우리말샘)가 사전에 있습니다.`);
    else if (w.code === 'MINE_KEPT') out.push(`생각해 둔 이름이라 남겨 두었습니다. 설정대로라면 빠질 이름입니다: ${w.message.slice(w.message.indexOf('— ') + 2)}.`);
    else if (w.code === 'BAD_CHAR') out.push(`${ch} 한자는 뜻이 좋지 않습니다.`);
  }
  for (const j of c.jawon) {
    if (j.weight < 0.4) out.push(`${j.char} 한자는 어떤 기운인지 뚜렷하지 않습니다.`);
    else if (j.el && n.avoid.includes(j.el)) out.push(`${j.char} 한자는 피하면 좋은 ${lab(j.el)} 기운입니다.`);
  }
  const sur = [...r.input.surname.hanja], given = c.jawon.map(j => j.char);
  const chars = [...sur, ...given];
  const els = [...sur.map(h => jawonOf(h).el), ...c.jawon.map(j => j.el)];
  for (let i = 0; i + 1 < els.length; i++) {
    const [a, b] = [els[i], els[i + 1]];
    if (a && b && relation(a, b) === 'ctl') out.push(`${chars[i]}(${KO[a]})${josa(KO[a], '과', '와')} ${chars[i + 1]}(${KO[b]})의 기운이 서로 부딪칩니다.`);
  }
  if (c.criteriaA && !c.criteriaA.allGil) out.push('획수 풀이(81수리)는 일부 나쁘게 나옵니다. 참고용입니다.');
  return out;
}

/** 살펴볼 점을 짧은 표시로 */
export function cautionTags(c: CandidateResult, r: PipelineResult): string[] {
  const n = neededElements(r);
  const tags: string[] = [];
  for (const w of c.check.warnings) {
    const q = w.message.match(/'([^']+)'/)?.[1] ?? '';
    if (w.code === 'PEER_SIMILAR') tags.push(`'${q}'${josa(q, '과', '와')} 비슷`);
    else if (w.code === 'ELDER_OVERLAP') tags.push('웃어른과 글자 겹침');
    else if (w.code === 'MEANING_NEGATIVE') tags.push('뜻 주의');
    else if (w.code === 'MINE_KEPT') tags.push('설정상 제외 대상');
    else if (w.code === 'DICT_WORD' || w.code === 'DICT_FULLNAME') tags.push('같은 소리 단어');
    else if (w.code === 'COURT_NONSTANDARD') tags.push('전산 입력 확인');
    else if (w.code === 'BAD_CHAR') tags.push('흉한 뜻');
  }
  if (c.jawon.some(j => j.weight < 0.4)) tags.push('기운 불분명');
  if (c.jawon.some(j => j.el && n.avoid.includes(j.el))) tags.push('피할 기운');
  const sur = [...r.input.surname.hanja];
  const els = [...sur.map(h => jawonOf(h).el), ...c.jawon.map(j => j.el)];
  for (let i = 0; i + 1 < els.length; i++) {
    const [a, b] = [els[i], els[i + 1]];
    if (a && b && relation(a, b) === 'ctl') tags.push(i === sur.length - 1 ? '성과 부딪침' : '글자끼리 부딪침');
  }
  return [...new Set(tags)];
}

function regionHtml(c: CandidateResult): string {
  const g = c.popularity?.region;
  if (!g) return '';
  const head = `시도별 순위(${g.years[0]}–${g.years[1]}): `;
  const main = g.hits ? `${g.sidoCount}개 시도에서 상위 20위에 ${g.hits}번 들었고, 가장 높았던 기록은 ${g.best!.year}년 ${g.best!.sido} ${g.best!.rank}위(${g.best!.count.toLocaleString('ko-KR')}건)입니다.` : '어느 시도에서도 상위 20위에 든 적 없습니다.';
  const h = g.home;
  const homeIn = h?.ranks.filter(x => x.rank !== null) ?? [];
  const home = !h ? '' : homeIn.length ? ` ${h.sido}: ${homeIn.map(x => `${x.year}년 ${x.rank}위`).join(', ')}.` : ` ${h.sido}에서는 상위 20위에 든 적 없습니다.`;
  return `<p class="pop">${esc(head + main + home)} <span class="src">대법원 출생신고 통계(시도별 상위 20개)</span></p>`;
}

function dictHtml(c: CandidateResult): string {
  const ws = c.check.warnings.filter(w => w.code === 'DICT_WORD' || w.code === 'DICT_FULLNAME');
  if (!ws.length) return '';
  const body = ws.map(w => (w.code === 'DICT_FULLNAME' ? `성 포함 '${w.message.match(/'([^']+)'/)?.[1]}': ` : '') + w.message.slice(w.message.indexOf(': ') + 2)).join(' / ');
  return `<p class="pop">같은 소리의 단어: ${esc(body)} <span class="src">국립국어원 우리말샘</span></p>`;
}

function popularityHtml(c: CandidateResult): string {
  const p = c.popularity;
  if (!p) return '';
  if (!p.inTop20) return p.region?.hits ? regionHtml(c) : ''; // 한 번도 상위 20위에 든 적 없으면 '추천 이름' 머리에 한 번만 적는다
  const yrs = p.recent.map(x => `${x.year} ${x.rank ? `${x.rank}위(${x.count!.toLocaleString('ko-KR')}건)` : '20위 밖'}`).join(', ');
  const share = p.genderShare ? ` 남녀 비율(상위 20위 기록 기준): 여 ${Math.round(p.genderShare.F * 100)}%, 남 ${Math.round(p.genderShare.M * 100)}%.` : '';
  return `<p class="pop">전국 순위: ${esc(yrs)}.${esc(share)} <span class="src">대법원 출생신고 통계</span></p>${regionHtml(c)}`;
}

function overlayHtml(c: CandidateResult, r: PipelineResult): string {
  const { saju, withName } = sajuWithName(c, r);
  const n = neededElements(r); const need = n.common.length ? n.common : n.some;
  const cells = (o: Record<Element, number>, extra?: Record<Element, number>) => ELEMENTS.flatMap(e => {
    const base = Array.from({ length: o[e] }, () => `<i class="cell e-${e}" title="${lab(e)}"></i>`);
    const add = extra ? Array.from({ length: extra[e] - o[e] }, () => `<i class="cell add e-${e}" title="${lab(e)} (이름)"></i>`) : [];
    return [...base, ...add];
  }).join('');
  const change = need.map(e => `${lab(e)} ${saju[e]}개 → ${withName[e]}개`).join(', ');
  return `<div class="overlay"><div><span>사주 8글자</span><span class="cells">${cells(saju)}</span></div>
<div><span>이름을 더하면</span><span class="cells">${cells(saju, withName)}</span></div><p class="small">필요한 기운: ${esc(change)}</p></div>`;
}

const shortMeaning = (m: string) => m.split(/[ /]/)[0].replace(/\([^)]*\)/g, '');

/** 추천 이유 한 단락 (계산 결과에서 만든 문장) */
export function reasonParagraph(c: CandidateResult, r: PipelineResult): string {
  const n = neededElements(r);
  const goodEls = n.common.length ? n.common : n.some;
  const full = r.input.surname.hangul + c.input.hangul;
  const s: string[] = [];
  const total = ELEMENTS.reduce((a, e) => a + c.eum[e], 0);
  const share = total ? Math.round(goodEls.reduce((a, e) => a + c.eum[e], 0) / total * 100) : 0;
  const parts: string[] = [];
  if (share >= 30) parts.push(`부를 때 소리의 ${share}%가 ${labs(goodEls)} 기운`);
  for (const e of goodEls) {
    const chars = c.jawon.filter(j => j.el === e && j.weight >= 0.4).map(j => j.char);
    if (chars.length) parts.push(`${chars.join(', ')} 한자${parts.length ? '도' : '가'} ${lab(e)} 기운`);
  }
  s.push(parts.length ? `${full}${josa(full, '은', '는')} ${parts.join('이고, ')}이라 이 아이에게 필요한 기운을 채웁니다.` : `${full}${josa(full, '은', '는')} 필요한 기운과 직접 겹치는 부분이 적습니다.`);
  if (c.criteriaA?.good) s.push('획수 풀이(81수리)에서도 좋게 나옵니다.');
  const cons = plainCons(c, r).filter(x => !x.startsWith('획수 풀이') && !x.includes('소리가 같은 단어'));
  if (cons.length) s.push(`다만 ${cons[0]}`);
  return s.join(' ');
}

/** 한글 이름별로 가장 좋은 조합 하나씩, 최대 n개 */
export function shortlist(r: PipelineResult, n = 5): { best: CandidateResult; others: CandidateResult[] }[] {
  const groups = new Map<string, CandidateResult[]>();
  for (const c of r.candidates.filter(x => x.rank)) {
    const g = groups.get(c.input.hangul) ?? [];
    g.push(c); groups.set(c.input.hangul, g);
  }
  return [...groups.values()].slice(0, n).map(([best, ...others]) => ({ best, others }));
}

const bar = (vals: Record<Element, number>, max: number, cls = 'bar') => {
  const sum = ELEMENTS.reduce((a, e) => a + vals[e], 0) || 1;
  return `<div class="${cls}" role="img" aria-label="${ELEMENTS.map(e => `${KO[e]} ${vals[e]}`).join(', ')}">${ELEMENTS.filter(e => vals[e] > 0).map(e => `<span class="seg e-${e}" style="width:${(vals[e] / (max || sum) * 100).toFixed(2)}%"></span>`).join('')}</div>`;
};
const meter = (v: number) => `<div class="meter"><span style="width:${Math.round(Math.max(0, Math.min(100, v)) * 10) / 10}%"></span></div>`;

/** 작명가(AI) 의견 한 줄: 이름다움 이유, 두 글자 합친 뜻, 원하는 뜻 맞음 */
function aiLine(c: CandidateResult): string {
  const n = c.input.hanjaNote, parts: string[] = [];
  if (c.namer) parts.push(`${c.namer.reason.replace(/[.\s]+$/, '')}.`);
  if (n) parts.push(`두 글자를 합치면 '${n.meaning}'${n.wishFit !== undefined ? `, 원하는 뜻과 맞음 ${n.wishFit}/5` : ''}.`);
  return parts.length ? `<p class="pop">작명가 의견: ${esc(parts.join(' '))} <span class="src">AI 판단</span></p>` : '';
}
/** '항목: 해결 방법' 가운데 해결 방법이 같은 것은 한 줄로 묶는다 */
function groupFixes(xs: string[]): string[] {
  const by = new Map<string, string[]>(), plain: string[] = [];
  for (const x of xs) {
    const i = x.indexOf(': ');
    if (i < 0) { plain.push(x); continue; }
    const k = x.slice(i + 2); by.set(k, [...(by.get(k) ?? []), x.slice(0, i)]);
  }
  return [...[...by].map(([fix, items]) => `${items.join(', ')}: ${fix}`), ...plain];
}

function nameRow(pick: { best: CandidateResult; others: CandidateResult[] }, no: number, r: PipelineResult): string {
  const c = pick.best, s = r.input.surname;
  const full = s.hangul + c.input.hangul;
  const tags = cautionTags(c, r);
  const fixes = groupFixes(fixSuggestions(c, r));
  return `<li class="name">
  <div class="rank">${no}</div>
  <div class="who">
    <p class="hanja">${esc(s.hanja + c.input.hanja)}</p>
    <p class="hangul">${esc(full)}${c.pronunciation !== full ? ` <span class="say">[${esc(c.pronunciation)}]</span>` : ''}</p>
    <p class="overall">전체 ${c.rank!.position}위</p>
    ${c.input.mine ? '<p class="overall">생각해 둔 이름</p>' : c.input.source && !c.input.source.startsWith('음절 조합') ? `<p class="overall">${esc(c.input.source)}</p>` : ''}
  </div>
  <div class="what">
    <ul class="meanings">${c.meanings.map(m => `<li><span class="ch e-${esc(c.jawon.find(j => j.char === m.char)?.el ?? 'none')}">${esc(m.char)}</span> ${esc(m.meaning)}</li>`).join('')}</ul>
    ${aiLine(c)}
    <p class="reason">${esc(reasonParagraph(c, r))}</p>
    ${c.meaningNote ? `<p class="note">${esc(c.meaningNote)} <span class="ai">AI 작성</span></p>` : ''}
    <div class="fit"><span>어울림 점수</span>${meter(c.rank!.key)}<b>${c.rank!.key.toFixed(1)}</b></div>
    <div class="sound"><span>부를 때 소리</span>${bar(c.eum, 0, 'bar thin')}<b></b></div>
    ${popularityHtml(c)}
    ${dictHtml(c)}
    ${overlayHtml(c, r)}
    <p class="h">항목별 평가</p>
    <table class="grades"><tbody>${axisGrades(c, r).map(g => `<tr><th>${esc(g.axis)}</th><td class="g g-${g.grade === '좋음' ? 'good' : g.grade === '보통' ? 'mid' : 'low'}">${esc(g.grade)}</td><td>${esc(g.note)}</td></tr>`).join('')}</tbody></table>
    ${tags.length ? `<p class="tags"><span>살펴볼 점</span>${tags.map(x => `<em>${esc(x)}</em>`).join('')}</p>` : ''}
    ${fixes.length ? `<p class="h">고치려면</p><ul class="fix">${fixes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${pick.others.length ? `<p class="others">같은 이름의 다른 한자: ${pick.others.map(o => `${esc(o.input.hanja)}(${o.rank!.position}위)`).join(', ')}</p>` : ''}
  </div>
</li>`;
}

export function renderSimple(r: PipelineResult, opts: { showAll?: boolean } = {}): string {
  const i = r.input, q = r.saju.quant, b = i.birth;
  const ranked = r.candidates.filter(c => c.rank);
  const SETTING = ['POPULAR_EXCLUDED', 'SIMILAR_EXCLUDED', 'USER_EXCLUDED'];
  const isPop = (c: CandidateResult) => c.check.reasons.some(x => SETTING.includes(x.code));
  const out = r.candidates.filter(c => c.check.eliminated && !isPop(c));
  const popOut = r.candidates.filter(c => c.check.eliminated && isPop(c));
  const n = neededElements(r);
  const sorted = [...ELEMENTS].sort((a, z) => q.byElement[z] - q.byElement[a]);
  const many = sorted.filter(e => q.byElement[e] >= 30), none = ELEMENTS.filter(e => q.byElement[e] === 0);
  const needLine = n.common.length
    ? (r.sets.length > 1 ? `풀이 방법 ${r.sets.length}가지 모두에서 ${labs(n.common)} 기운을 보태라고 나옵니다.` : `${labs(n.common)} 기운을 보태는 이름이 좋다고 봅니다.`)
    : `풀이 방법에 따라 ${labs(n.some)} 기운이 필요하다고 나옵니다.`;
  const mine = [...new Set(i.candidates.filter(c => c.mine).map(c => c.hangul))];
  const mineHtml = mine.map(h => {
    const vs = ranked.filter(c => c.input.hangul === h);
    const best = vs[0];
    if (!best) { const why = i.candidates.length ? r.candidates.find(c => c.input.hangul === h)?.check.reasons[0]?.message : undefined; return `<li><b>${esc(i.surname.hangul + h)}</b>: 추천에서 빠졌습니다.${why ? ` 이유: ${esc(why)}` : ''}</li>`; }
    return `<li><b>${esc(i.surname.hangul + h)}</b>: 넣어 본 한자 조합 ${vs.length}개 중 가장 높은 것은 ${esc(i.surname.hanja + best.input.hanja)}이고, 전체 ${ranked.length}개 중 ${best.rank!.position}위입니다.${plainCons(best, r).length ? ` 살펴볼 점: ${esc(plainCons(best, r)[0])}` : ''}</li>`;
  }).join('');
  const picks = shortlist(r);
  const multi = r.sets.length > 1;

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(i.surname.hangul)}씨 아이 이름 풀이</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600&family=Noto+Serif+KR:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{--paper:#f3f5f7;--ink:#1d2731;--mute:#5b6773;--rule:#d5dbe1;--panel:#ffffff;
--e-木:#2f7d68;--e-火:#c2463b;--e-土:#8b6844;--e-金:#d4a72c;--e-水:#25344f;}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--paper:#151a1f;--ink:#e6eaee;--mute:#9aa6b2;--rule:#2c353e;--panel:#1c232a;
--e-木:#4fae93;--e-火:#e2685c;--e-土:#b48e63;--e-金:#e6c25a;--e-水:#6f8ab8;}}
:root[data-theme="dark"]{--paper:#151a1f;--ink:#e6eaee;--mute:#9aa6b2;--rule:#2c353e;--panel:#1c232a;--e-木:#4fae93;--e-火:#e2685c;--e-土:#b48e63;--e-金:#e6c25a;--e-水:#6f8ab8;}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 "IBM Plex Sans KR","Apple SD Gothic Neo",sans-serif}
main{max-width:720px;margin:0 auto;padding:40px 16px 80px}
h1,h2,.hanja,.rank{font-family:"Noto Serif KR",serif}
h1{font-size:30px;line-height:1.3;margin:0 0 6px}
.sub{color:var(--mute);margin:0 0 40px}
h2{font-size:21px;margin:56px 0 14px}
p{margin:0 0 10px}
.bar{display:flex;height:36px;border-radius:6px;overflow:hidden;background:var(--rule)}
.bar.thin{height:10px;border-radius:5px;flex:1}
.seg{display:block;height:100%}
${ELEMENTS.map(e => `.e-${e}{background:var(--e-${e})}`).join('')}
.e-none{background:var(--rule)}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;margin:10px 0 0;padding:0;list-style:none;font-size:15px}
.legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.legend .zero{color:var(--mute)}.small-legend{font-size:13px;color:var(--mute);margin:4px 0 8px}
.need{background:var(--panel);border-left:6px solid var(--need);padding:18px 20px;margin:28px 0 0;border-radius:0 8px 8px 0}
.need p:last-child{margin:0}
.need b{font-size:19px}
ol.names{list-style:none;padding:0;margin:0}
.name{display:grid;grid-template-columns:40px 150px 1fr;gap:0 20px;padding:26px 0;border-top:1px solid var(--rule)}
.rank{font-size:26px;color:var(--mute);line-height:1.2}
.hanja{font-size:34px;font-weight:700;line-height:1.15;margin:0;letter-spacing:.04em}
.hangul{font-size:17px;margin:4px 0 0}
.say{color:var(--mute);font-size:14px}
.meanings{list-style:none;padding:0;margin:0 0 8px}
.meanings li{margin:2px 0}
.ch{display:inline-block;min-width:28px;text-align:center;color:#fff;border-radius:4px;font-family:"Noto Serif KR",serif;margin-right:6px}
.ch.e-金{color:#1d2731}
.note{color:var(--mute)}
.ai{font-size:12px;border:1px solid var(--rule);border-radius:4px;padding:0 5px;white-space:nowrap}
.fit,.sound{display:flex;align-items:center;gap:12px;font-size:14px;color:var(--mute);margin:8px 0}
.fit>span,.sound>span{width:84px;flex:none}.fit>b,.sound>b{width:44px;flex:none;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
.meter{flex:1;height:10px;background:var(--rule);border-radius:5px;overflow:hidden}
.meter span{display:block;height:100%;background:var(--ink)}
.h{font-weight:600;margin:14px 0 2px}
.overall{font-size:13px;color:var(--mute);margin:6px 0 0}
.reason{margin:8px 0 6px}
.tags{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;margin:10px 0 0}
.tags span{color:var(--mute);margin-right:4px}
.tags em{font-style:normal;border:1px solid var(--e-火);color:var(--ink);border-radius:999px;padding:0 9px}
.others{font-size:13px;color:var(--mute);margin:8px 0 0}
.pop{font-size:13px;margin:10px 0 0}
.overlay{margin:12px 0 4px;font-size:13px;color:var(--mute)}
.overlay>div{display:flex;align-items:center;gap:10px;margin:3px 0}
.overlay>div>span:first-child{width:84px;flex:none}
.cells{display:flex;flex-wrap:wrap;gap:3px}
.cell{display:inline-block;width:16px;height:16px;border-radius:3px}
.cell.add{outline:2px solid var(--ink);outline-offset:1px}
.grades{width:100%;font-size:13px;margin:4px 0}
.grades th{width:84px;color:var(--mute);font-weight:400;text-align:left;padding:4px 6px 4px 0;border-bottom:1px solid var(--rule)}
.grades td{padding:4px 6px;border-bottom:1px solid var(--rule)}
.g{width:64px;font-weight:600;white-space:nowrap}.g-good{color:var(--e-木)}.g-mid{color:var(--mute)}.g-low{color:var(--e-火)}
.fix{margin:0;padding-left:20px;font-size:14px}
h3{font-size:16px;margin:22px 0 6px}
.method{font-size:14px;color:var(--mute)}
.method h2{color:var(--ink)}
.print-btn{float:right;font:inherit;font-size:14px;background:var(--panel);color:var(--ink);border:1px solid var(--rule);border-radius:6px;padding:6px 12px;cursor:pointer}
.print-btn:focus-visible{outline:2px solid var(--e-水);outline-offset:2px}
.pros,.cons{margin:0;padding-left:20px}
.cons li::marker{color:var(--e-火)}
table{border-collapse:collapse;width:100%;font-size:15px}
th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--rule)}
th{font-weight:600;color:var(--mute)}
td.num{text-align:right;font-variant-numeric:tabular-nums}
details{margin:12px 0;border-top:1px solid var(--rule);padding-top:12px}
summary{cursor:pointer;font-weight:600}
summary:focus-visible,a:focus-visible{outline:2px solid var(--e-水);outline-offset:3px}
.small{font-size:14px;color:var(--mute)}
@media (max-width:620px){.name{grid-template-columns:36px 1fr}.what{grid-column:2}.hanja{font-size:28px}.fit>span,.sound>span{width:76px}}
@page{size:A4;margin:16mm 14mm}
@media print{:root{--paper:#fff;--panel:#f5f7f9}body{background:#fff;font-size:12.5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:none;padding:0}.print-btn{display:none}h2{margin:28px 0 10px}.name{break-inside:avoid;padding:16px 0}
.all,.method{break-before:page}.hanja{font-size:28px}}
</style></head><body><main>
<button class="print-btn" type="button" onclick="window.print()">PDF로 저장</button>
<h1>${esc(i.surname.hangul)}씨 아이 이름 풀이</h1>
<p class="sub">${b.calendar === 'lunar' ? '음력' : '양력'} ${b.year}년 ${b.month}월 ${b.day}일 ${b.hour}시 ${String(b.minute).padStart(2, '0')}분 출생 기준${i.wish?.trim() ? `<br>원하는 이름 뜻: ${esc(i.wish.trim())}` : ''}</p>

<h2>사주에 담긴 기운</h2>
<p>태어난 때를 다섯 가지 기운으로 나눠 양을 잰 것입니다.</p>
${bar(q.byElement, 120)}
<ul class="legend">${sorted.map(e => `<li class="${q.byElement[e] ? '' : 'zero'}"><i class="e-${e}"></i>${lab(e)} ${q.byElement[e]}</li>`).join('')}</ul>
<p style="margin-top:14px">${many.length ? `${labs(many)} 기운은 넉넉하고` : '기운이 고르게 나뉘어 있고'}${none.length ? `, ${labs(none)} 기운은 전혀 없습니다.` : ', 비어 있는 기운은 없습니다.'}</p>

<div class="need" style="--need:var(--e-${(n.common[0] ?? n.some[0] ?? '金')})"><p><b>그래서 필요한 기운: ${labs(n.common.length ? n.common : n.some)}</b></p>
<p>${needLine}${n.avoid.length ? ` 반대로 ${labs(n.avoid)} 기운은 줄이는 편이 좋습니다.` : ''}</p>
${multi ? `<p class="small">이 사주는 풀이 방법에 따라 필요한 기운이 조금 다르게 나옵니다. 어느 풀이로 봐도 무리가 없는 이름을 위에 두었습니다.</p>` : ''}</div>

<h2>추천 이름</h2>
${picks.length ? `<p class="small">넣어 본 이름 ${ranked.length}개 중에서 한글 이름마다 가장 좋은 한자 조합을 골라 ${picks.length}개를 추렸습니다. 점수는 100점 만점이 아니라 후보끼리 비교하는 값입니다.${picks.every(p => p.best.popularity && !p.best.popularity.inTop20 && !p.best.popularity.region?.hits) ? ' 추천 이름은 모두 2008년 이후 전국·시도별 상위 20위에 든 적 없는 이름입니다(대법원 출생신고 통계).' : ''}</p><ul class="legend small-legend">${ELEMENTS.map(e => `<li><i class="e-${e}"></i>${lab(e)}</li>`).join('')}</ul><ol class="names">${picks.map((p, k) => nameRow(p, k + 1, r)).join('')}</ol>` : '<p>검사를 통과한 이름이 없습니다. 아래 탈락 이유를 보고 한자나 이름을 바꿔 다시 넣어 주세요.</p>'}

${mine.length ? `<h2>생각해 두신 이름</h2><ul>${mineHtml}</ul>` : ''}

${opts.showAll && ranked.length > picks.length ? `<section class="all"><h2>넣어 본 이름 전체</h2><table><thead><tr><th>순위</th><th>이름</th><th class="num">점수</th><th>살펴볼 점</th></tr></thead><tbody>${ranked.map(c => `<tr><td>${c.rank!.position}</td><td>${esc(i.surname.hangul + c.input.hangul)} ${esc(i.surname.hanja + c.input.hanja)}</td><td class="num">${c.rank!.key}</td><td>${cautionTags(c, r).map(esc).join(', ') || '없음'}</td></tr>`).join('')}</tbody></table></section>` : ''}

${opts.showAll && popOut.length ? `<h2>설정으로 뺀 이름</h2><p class="small">입력에서 정한 설정(흔한 이름, 비슷한 이름, 빼기로 한 이름)에 따라 뺐습니다. 법적으로 쓸 수 없는 이름은 아닙니다. 같은 이름의 한자 조합은 하나로 묶었습니다.</p><ul>${[...new Map(popOut.map(c => [c.input.hangul, c])).values()].map(c => `<li><b>${esc(c.input.hangul)}</b>: ${c.check.reasons.filter(x => SETTING.includes(x.code)).map(x => esc(x.message)).join(' ')}</li>`).join('')}</ul>` : ''}

${opts.showAll && out.length ? `<h2>쓸 수 없는 이름</h2><ul>${out.map(c => `<li><b>${esc(c.input.hangul)} ${esc(c.input.hanja)}</b>: ${c.check.reasons.map(x => esc(x.message)).join(' ')}</li>`).join('')}</ul>` : ''}

<section class="method"><h2>계산 방법과 한계</h2>
<h3>어떻게 계산했나</h3>
<ul>
<li>사주 기운의 양은 이재승(2019)의 위치별 가중치로 쟀습니다. 태어난 달(월지)이 가장 큰 비중입니다.</li>
<li>필요한 기운은 같은 논문의 방법을 따랐습니다. 사주가 약하면 돕는 기운, 강하면 덜어 주는 기운입니다. 계절이 너무 춥거나 더우면 그것을 먼저 맞춥니다.</li>
<li>이름 점수는 부를 때 소리 40%, 한자가 가진 기운 40%, 성과 이름 한자의 어울림 20%로 합쳤습니다. 이 비율은 논문에 없어 이 도구가 정한 값입니다.</li>
<li>한자 기운은 이재승(2024)의 한자 부수 214개 분류를 따랐습니다.</li>
<li>쓸 수 있는 한자인지는 대법원 인명용 한자표(2024년 6월 시행)로 확인했습니다.</li>
<li>획수 풀이(81수리)는 작명소에서 흔히 쓰지만 학계에서는 근거를 인정하지 않아 순위에 넣지 않았습니다.</li>
</ul>
<h3>알아 둘 점</h3>
<ul>
<li>이 풀이는 특정 학설을 그대로 계산한 결과입니다. 이름이 삶에 영향을 준다는 과학적 근거는 없습니다.</li>
<li>출생 시각이 바뀌면 사주 기운과 순위가 달라질 수 있습니다.</li>
<li>한자 뜻은 대법원 인명용 한자 사전의 풀이입니다. "AI 작성"이 붙은 문장만 AI가 썼습니다.</li>
<li>근거와 계산 과정 전체는 함께 만든 상세 리포트에 있습니다.</li>
</ul></section>
</main></body></html>`;
}
