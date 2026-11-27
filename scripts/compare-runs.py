#!/usr/bin/env python3
"""리포트 결과 두 개 이상을 비교한다(예: 같은 신청서를 Opus·Qwen으로 만든 결과).
usage: python3 -I scripts/compare-runs.py 이름=결과폴더 이름=결과폴더 ... [--top 10] [--judge] [--md out.md]
- 상위 N(한글 이름별 1위 한자): 이름·한자, 원하는 뜻 맞음 점수, 이름다움 점수
- --judge: 상위 N 한자 짝을 섞어 블라인드 심사(prompts/eval/judge-hanja.md, 신청서에 원하는 뜻이 있으면 judge-wish.md도).
  심사는 LLM_PROVIDER=claude-cli(Opus)로 고정해 비교 대상 모델과 분리한다.
"""
import json, os, random, subprocess, sys, statistics as st

args = sys.argv[1:]
def opt(k, d=None, flag=False):
    if k not in args: return d
    i = args.index(k)
    if flag: del args[i]; return True
    v = args[i + 1]; del args[i:i + 2]; return v
top_n = int(opt('--top', '10')); judge = opt('--judge', False, True); md = opt('--md', '')
runs = dict(a.split('=', 1) for a in args)

def best(d):
    r = json.load(open(os.path.join(d, 'result.json'), encoding='utf-8'))
    cs = sorted([c for c in r['candidates'] if c.get('rank')], key=lambda c: c['rank']['position'])
    seen = {}
    for c in cs:
        seen.setdefault(c['input']['hangul'], c)
    return list(seen.values())[:top_n], r['input']

tops = {k: best(d) for k, d in runs.items()}
wish = next(iter(tops.values()))[1].get('wish')
sex = 'F' if next(iter(tops.values()))[1].get('gender') == '여' else 'M'
out = [f'# 결과 비교 (상위 {top_n})\n', f"원하는 뜻: {wish or '없음'}\n"]
for k, (cs, _) in tops.items():
    out.append(f'## {k}')
    for i, c in enumerate(cs):
        n = c['input'].get('hanjaNote') or {}
        out.append(f"{i + 1}. {c['input']['hangul']} {c['input']['hanja']} — {n.get('meaning', '')} (원하는 뜻 {n.get('wishFit', '-')}, 이름다움 {(c.get('namer') or {}).get('score', '-')})")
    out.append('')
keys = list(tops)
for i in range(len(keys)):
    for j in range(i + 1, len(keys)):
        a, b = tops[keys[i]][0], tops[keys[j]][0]
        na, nb = {c['input']['hangul'] for c in a}, {c['input']['hangul'] for c in b}
        ha, hb = {(c['input']['hangul'], c['input']['hanja']) for c in a}, {(c['input']['hangul'], c['input']['hanja']) for c in b}
        out.append(f'- {keys[i]} vs {keys[j]}: 이름 겹침 {len(na & nb)}/{top_n}, 이름+한자 겹침 {len(ha & hb)}/{top_n}')

if judge:
    items, key = [], {}
    for k, (cs, _) in tops.items():
        for c in cs:
            iid = f'c{len(items) + 1:03d}'
            items.append({'id': iid, 'sex': sex, 'name': c['input']['hangul'], 'hanja': c['input']['hanja'], **({'wish': wish} if wish else {}),
                          'chars': [{'hanja': m['char'], 'meaning': m['meaning']} for m in c['meanings']]})
            key[iid] = k
    random.Random(3).shuffle(items)
    tmp = os.path.join('private', 'compare-items.json')
    json.dump(items, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    env = {**os.environ, 'LLM_PROVIDER': 'claude-cli'}
    prompts = [('뜻', 'prompts/eval/judge-hanja.md')] + ([('원하는 뜻 맞음', 'prompts/eval/judge-wish.md')] if wish else [])
    out.append('\n## 블라인드 심사 (Opus, 1~5, 어느 결과인지 숨김)')
    for label, p in prompts:
        res = os.path.join('private', f'compare-judge-{os.path.basename(p)}.json')
        subprocess.run(['npx', 'tsx', 'scripts/llm-judge-hanja.ts', tmp, res, '--prompt', p], check=True, env=env, capture_output=True)
        j = json.load(open(res, encoding='utf-8'))
        for k in tops:
            sc = [j[i]['score'] for i, v in key.items() if v == k]
            out.append(f"- {label} · {k}: 평균 {st.mean(sc):.2f}, 2점 이하 {sum(s <= 2 for s in sc)}개")
text = '\n'.join(out) + '\n'
if md: open(md, 'w', encoding='utf-8').write(text)
print(text)
