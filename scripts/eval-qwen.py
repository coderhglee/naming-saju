#!/usr/bin/env python3
"""Qwen 이름다움 심사 품질을 Opus 기준과 비교한다.
usage: python3 -I scripts/eval-qwen.py --opus a.json,b.json,... --model 이름=r1.json,r2.json,r3.json [--model ...] [--md out.md]
- 기준: Opus 여러 회차 평균 점수(prompts/namer/naturalness-v3.md, 같은 이름 255개)
- 반복 일치: 같은 모델 회차끼리 점수 상관, 65·72점 판정 일치
- Opus와 비교: 3회 평균 점수의 상관·평균 차, 65·72점 판정 일치, 잘못 통과(Opus 평균 50 미만인데 72 이상)·잘못 탈락(Opus 72 이상인데 65 미만)
"""
import json, sys, statistics as st
from itertools import combinations

args = sys.argv[1:]
def opt(k, many=False):
    vals = []
    while k in args:
        i = args.index(k); vals.append(args[i + 1]); del args[i:i + 2]
    return vals if many else (vals[0] if vals else '')
load = lambda p: {k: v['score'] for k, v in json.load(open(p, encoding='utf-8')).items()}
opus = [load(p) for p in opt('--opus').split(',')]
models = {}
for m in opt('--model', many=True):
    k, ps = m.split('=', 1); models[k] = [load(p) for p in ps.split(',')]
md = opt('--md')
names = sorted(set.intersection(*[set(r) for r in opus + [r for rs in models.values() for r in rs]]))
avg = lambda runs: {n: st.mean(r[n] for r in runs) for n in names}

def pearson(a, b):
    xs, ys = [a[n] for n in names], [b[n] for n in names]
    mx, my = st.mean(xs), st.mean(ys)
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    return num / ((sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys)) ** 0.5)
def spearman(a, b):
    rk = lambda d: {n: i for i, n in enumerate(sorted(names, key=lambda n: d[n]))}
    return pearson(rk(a), rk(b))
agree = lambda a, b, t: sum((a[n] >= t) == (b[n] >= t) for n in names) / len(names)

O = avg(opus)
out = [f'# Qwen 이름다움 심사 비교 (이름 {len(names)}개, 프롬프트 v3)\n',
       f'Opus 기준: {len(opus)}회 평균. Opus 회차끼리 상관 평균 {st.mean(pearson(a, b) for a, b in combinations(opus, 2)):.3f}, 72점 판정 일치 {st.mean(agree(a, b, 72) for a, b in combinations(opus, 2)):.0%}\n',
       '| 모델 | 평균 점수 | 72 이상 | 65 미만 | 회차끼리 상관 | 회차끼리 72 판정 일치 | Opus와 상관(피어슨/순위) | Opus와 평균 차 | Opus와 65 판정 일치 | 72 판정 일치 | 잘못 통과 | 잘못 탈락 |',
       '|---|---|---|---|---|---|---|---|---|---|---|---|']
rows = {'Opus(기준)': opus, **models}
for k, runs in rows.items():
    A = avg(runs)
    within = list(combinations(runs, 2))
    wc = f"{st.mean(pearson(a, b) for a, b in within):.3f}" if within else '-'
    wa = f"{st.mean(agree(a, b, 72) for a, b in within):.0%}" if within else '-'
    fa = [n for n in names if O[n] < 50 and A[n] >= 72]
    fr = [n for n in names if O[n] >= 72 and A[n] < 65]
    out.append(f"| {k} | {st.mean(A.values()):.1f} | {sum(v >= 72 for v in A.values())} | {sum(v < 65 for v in A.values())} | {wc} | {wa} | "
               f"{pearson(A, O):.3f}/{spearman(A, O):.3f} | {st.mean(abs(A[n] - O[n]) for n in names):.1f} | {agree(A, O, 65):.0%} | {agree(A, O, 72):.0%} | {len(fa)} | {len(fr)} |")
for k, runs in models.items():
    A = avg(runs)
    fa = sorted((n for n in names if O[n] < 50 and A[n] >= 72), key=lambda n: O[n])
    fr = sorted((n for n in names if O[n] >= 72 and A[n] < 65), key=lambda n: -O[n])
    top = lambda d: [n for n in sorted(names, key=lambda n: -d[n])[:20]]
    out.append(f"\n## {k}\n- 상위 20 겹침(Opus 기준): {len(set(top(A)) & set(top(O)))}/20")
    out.append(f"- 상위 10: {', '.join(f'{n}({A[n]:.0f}, Opus {O[n]:.0f})' for n in top(A)[:10])}")
    out.append(f"- 잘못 통과(Opus 50 미만, {k} 72 이상): {', '.join(f'{n}({O[n]:.0f}→{A[n]:.0f})' for n in fa) or '없음'}")
    out.append(f"- 잘못 탈락(Opus 72 이상, {k} 65 미만): {', '.join(f'{n}({O[n]:.0f}→{A[n]:.0f})' for n in fr) or '없음'}")
    for n in ['세서', '세유', '지은', '지현', '하유', '하서', '서이', '해윤']:
        if n in A: out[-1] += ''
    out.append(f"- 확인용 이름: {', '.join(f'{n} Opus {O[n]:.0f} / {A[n]:.0f}' for n in ['세서', '세유', '지은', '하유', '하서', '서이', '해윤', '서린'] if n in A)}")
text = '\n'.join(out) + '\n'
if md: open(md, 'w', encoding='utf-8').write(text)
print(text)
