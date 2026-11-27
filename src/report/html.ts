import type { Element, Note, PipelineResult } from '../types.js';
import { ELEMENTS } from '../types.js';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const badge = (n: Note) => (n.interpretive ? ' <span class="b interp">해석값</span>' : '');
const noteLi = (n: Note) => `<li><code>${esc(n.code)}</code> ${esc(n.message)}${badge(n)}${n.source ? ` <span class="src">${esc(n.source)}</span>` : ''}</li>`;
const elRow = (r: Record<Element, number | string>) => ELEMENTS.map(e => `<td>${esc(r[e])}</td>`).join('');

const FIXED_INTERP = [
  '오행 역할 가중치: 용신 1.0, 희신 0.7, 길신 0.4, 한신 0, 구신 −0.5, 기신 −1.0',
  '기준 B 총점 = 0.4 × 음오행 + 0.4 × 자원오행 + 0.2 × 상생 배열',
  '여러 용신 해석이 있으면 해석별 총점의 최솟값으로 정렬',
  '부수 강약 가중치: 강 1.0, 중 0.7, 약 0.4, 미약/불명 0.2, 불명 0',
  '기준 A "양호" = 4격 모두 길수 + 초성 배열 길격 (순위 미반영)',
  '자시: 정자시(진태양시 23:00에 일주 변경)',
];

export function renderHtml(r: PipelineResult): string {
  const i = r.input, q = r.saju.quant;
  const ranked = r.candidates.filter(c => c.rank), out = r.candidates.filter(c => c.check.eliminated);
  const top = ranked.slice(0, 3).map(c => `<li><b>${esc(i.surname.hangul + c.input.hangul)}</b> (${esc(i.surname.hanja + c.input.hanja)}) — 기준 B ${c.rank!.key}${c.criteriaA?.good ? ' <span class="b ab">A·B 모두 양호</span>' : ''}</li>`).join('');
  const warn = r.notes.filter(n => /SUSPECT|SENSITIVE|MISMATCH|BOUNDARY|JASI|INFEASIBLE|NOT_NAEGYEOK/.test(n.code));
  const sets = r.sets.map(s => `<tr><th>${esc(s.label)}</th>${elRow(s.roles)}</tr>`).join('');
  const candHtml = ranked.map(c => {
    const a = c.criteriaA;
    return `<section class="cand"><h3>${c.rank!.position}. ${esc(i.surname.hangul + c.input.hangul)} <small>${esc(i.surname.hanja + c.input.hanja)} · 발음 [${esc(c.pronunciation)}]</small></h3>
<p>정렬 키 ${c.rank!.key} (평균 ${c.rank!.mean}), 이 이름이 따르는 해석: ${esc(r.sets.find(s => s.id === c.rank!.followsSet)?.label)}</p>
<table><tr><th>해석</th><th>음오행</th><th>자원오행</th><th>배열</th><th>총점</th></tr>${c.scores.map(s => `<tr><td>${esc(r.sets.find(x => x.id === s.setId)?.label)}</td><td>${s.eum}</td><td>${s.ja}</td><td>${s.bae}</td><td><b>${s.total}</b></td></tr>`).join('')}</table>
<p>글자 뜻: ${c.meanings.map(m => `${esc(m.char)} ${esc(m.meaning)}`).join(' · ')} <span class="src">대법원 인명용 한자 조회</span></p>
${c.meaningNote ? `<p class="llm"><span class="b llmb">LLM 해석</span> 뜻 풀이: ${esc(c.meaningNote)}</p>` : ''}
<h4>기준 B 근거</h4><table><tr><th></th>${ELEMENTS.map(e => `<th>${e}</th>`).join('')}</tr><tr><th>음오행 (해례본)</th>${elRow(c.eum)}</tr></table>
<p>자원오행: ${c.jawon.map(j => `${esc(j.char)}=${esc(j.el ?? '불명')}(${j.weight}${j.via === 'ganji' ? ', 간지' : j.via === 'conditional' ? ', 조건부' : ''})`).join(' · ')} <span class="src">이재승 2024 214부수</span></p>
<h4>기준 A (참고) <span class="b warn">1920년대 일본 구마사키 기원 관행</span></h4>
${a ? `<p>원획 ${a.strokes.surname.join('+')} / ${a.strokes.given.join('+')} → 원격 ${a.sagyeok.won}(${a.gil.won ? '길' : '흉'}) 형격 ${a.sagyeok.hyeong}(${a.gil.hyeong ? '길' : '흉'}) 이격 ${a.sagyeok.i}(${a.gil.i ? '길' : '흉'}) 정격 ${a.sagyeok.jeong}(${a.gil.jeong ? '길' : '흉'}), 초성 배열 ${a.choseong}</p>` : '<p>획수 정보 없음</p>'}
${c.check.warnings.length ? `<h4>경고</h4><ul>${c.check.warnings.map(noteLi).join('')}${c.jawon.flatMap(j => j.notes).map(noteLi).join('')}</ul>` : c.jawon.some(j => j.notes.length) ? `<h4>경고</h4><ul>${c.jawon.flatMap(j => j.notes).map(noteLi).join('')}</ul>` : ''}
${c.narrative ? `<p class="llm"><span class="b llmb">LLM 서술</span> ${esc(c.narrative)}</p>` : ''}</section>`;
  }).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>작명 리포트</title>
<style>:root{--fg:#1d1d1f;--bg:#fff;--mut:#666;--line:#ddd;--acc:#8a4b08}@media (prefers-color-scheme:dark){:root{--fg:#eee;--bg:#161616;--mut:#aaa;--line:#333;--acc:#e0a35a}}
body{font-family:-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:var(--fg);background:var(--bg);max-width:880px;margin:0 auto;padding:16px;line-height:1.55}
table{border-collapse:collapse;margin:6px 0}td,th{border:1px solid var(--line);padding:3px 8px;text-align:center}h2{border-bottom:2px solid var(--acc);padding-bottom:4px;margin-top:32px}
.b{font-size:.75em;border-radius:4px;padding:1px 6px;border:1px solid var(--acc);color:var(--acc)}.src{color:var(--mut);font-size:.85em}.cand{border:1px solid var(--line);border-radius:8px;padding:8px 14px;margin:12px 0}
code{font-size:.8em;color:var(--mut)}@media print{.cand{break-inside:avoid}}</style></head><body>
<h1>작명 리포트: ${esc(i.surname.hangul)}(${esc(i.surname.hanja)})씨</h1>
<h2>1. 요약</h2><ol>${top || '<li>통과한 후보 없음</li>'}</ol>
<p>용희신 해석 ${r.sets.length}개, 강약 ${esc(q.stage)}(${q.support}).</p>${warn.length ? `<ul>${warn.map(noteLi).join('')}</ul>` : ''}
<h2>2. 사주 원국</h2><p>입력 ${esc(i.birth.calendar === 'lunar' ? '음력' : '양력')} ${i.birth.year}-${i.birth.month}-${i.birth.day} ${i.birth.hour}:${String(i.birth.minute).padStart(2, '0')} → 진태양시 ${r.saju.correctedTime.hour}:${String(r.saju.correctedTime.minute).padStart(2, '0')}</p>
<table><tr><th>연</th><th>월</th><th>일</th><th>시</th></tr><tr>${r.saju.pillars.map(p => `<td><b>${esc(p)}</b></td>`).join('')}</tr></table>
<table><tr><th></th>${ELEMENTS.map(e => `<th>${e}</th>`).join('')}</tr><tr><th>계량 (표 2)</th>${elRow(q.byElement)}</tr></table>
<p class="src">이재승 2019 표 2 가중치, 지지는 본기 오행. 만세력: manseryeok 2.0.0, 교차검증 @fullstackfamily/manseryeok 1.3.0</p>
<h2>3. 용희신 도출</h2><table><tr><th>해석</th>${ELEMENTS.map(e => `<th>${e}</th>`).join('')}</tr>${sets}</table>
${r.sets.map(s => `<h4>${esc(s.label)}</h4><ul>${s.basis.map(noteLi).join('')}</ul>`).join('')}
<h4>판정 과정</h4><ul>${r.notes.map(noteLi).join('')}</ul>
<h4>합충 감지</h4><p>천간합 ${r.saju.hapchung.cheonganHap.map(x => esc(x.join(''))).join(', ') || '없음'} / 삼합 ${r.saju.hapchung.samhap.map(x => esc(x.branches.join('') + x.el)).join(', ') || '없음'} / 방합 ${r.saju.hapchung.banghap.map(x => esc(x.branches.join('') + x.el)).join(', ') || '없음'} / 육합 ${r.saju.hapchung.yukhap.map(x => esc(x.join(''))).join(', ') || '없음'} / 충 ${r.saju.hapchung.chung.map(x => esc(x.join(''))).join(', ') || '없음'}</p>
<h2>4. 후보별 상세</h2>${candHtml || '<p>통과한 후보 없음</p>'}
<h2>5. 탈락 후보</h2>${out.length ? `<ul>${out.map(c => `<li><b>${esc(c.input.hangul)}(${esc(c.input.hanja)})</b> 탈락: ${c.check.reasons.map(x => esc(x.message)).join('; ')}</li>`).join('')}</ul>` : '<p>없음</p>'}
<h2>6. 출처와 한계</h2><ul>
<li>용신: 이재승(2019) 「사주명조의 計量化를 통한 성명학적 用神法 고찰」 『동방문화와 사상』 6집 (계량화 표 2, 조후 충족 요건, 격국용신 병행)</li>
<li>종격 신호: 이재승(2018) 「현대 사회의 종격사주에 대한 고찰」 『인문사회21』 9(2)</li>
<li>음오행·작명 원칙: 이재승·김만태(2017a) 『인문사회21』 8(4) (해례본, 초30·중40·종30)</li>
<li>자원오행: 이재승(2024) 「인명 한자 214 부수의 자원에 의한 성명학적 오행 배속」 『인문사회과학연구』 6(5)</li>
<li>인명용 한자: 대법원 인명용 한자표(2024. 6. 11. 시행), 인명용 한자 조회 API 재조회(2026-11-26)</li>
<li>해석값(논문에 수치가 없어 이 도구가 정한 값): ${FIXED_INTERP.map(esc).join(' / ')}</li>
<li>한계: 합충에 의한 용신 변화는 감지·경고만 함(원 논문의 한계와 같음). 병약용신·자원오행 12원칙 미적용. 성명학의 효과는 실증된 적이 없으며, 이 리포트는 위 학설을 재현한 결과임.</li></ul>
</body></html>`;
}
