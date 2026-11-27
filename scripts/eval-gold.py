#!/usr/bin/env python3
"""사람 평가(정답)와 작명가 설정 비교.
usage: python3 -I scripts/eval-gold.py <ratings 폴더 또는 json> <작명가 없이 채점한 result.json> <label=grades.json>...
- ratings: 평가 페이지 db의 ratings 문서들(ArtifactData list out_dir로 저장) — {raters: {평가자: {scores: {이름: 1~5}}}}
- 사람 점수 = 평가자 평균(1~5). 작명가 점수 = score, 없으면 등급 대표값(상 80, 중 55, 하 25)
- 지표: 순위상관(Spearman), 사람 4점 이상 이름이 설정의 '하'로 빠진 수(놓침), 사람 2점 이하 이름이 '상'을 받은 수(오판)
- 혼합 비율: 최종 순위 점수 = (1-w)·사주 점수 + w·작명가 점수 가 사람 점수와 얼마나 맞는지 w별로 본다
"""
import json
import sys
from pathlib import Path

def rank(xs):
    o = sorted(range(len(xs)), key=lambda i: xs[i]); r = [0.0] * len(xs); i = 0
    while i < len(o):
        j = i
        while j + 1 < len(o) and xs[o[j + 1]] == xs[o[i]]: j += 1
        for k in range(i, j + 1): r[o[k]] = (i + j) / 2
        i = j + 1
    return r
def spearman(a, b):
    ra, rb = rank(a), rank(b); n = len(a); ma, mb = sum(ra) / n, sum(rb) / n
    cov = sum((x - ma) * (y - mb) for x, y in zip(ra, rb)); va = sum((x - ma) ** 2 for x in ra) ** .5; vb = sum((y - mb) ** 2 for y in rb) ** .5
    return cov / (va * vb) if va and vb else 0.0

src = Path(sys.argv[1])
docs = [json.loads(p.read_text(encoding="utf-8")) for p in (src.rglob("*.json") if src.is_dir() else [src])]
per = {}
for d in docs:
    body = d.get("data", d)
    for who, r in (body.get("raters") or {}).items():
        for n, v in (r.get("scores") or {}).items():
            per.setdefault(n, []).append(v)
human = {n: sum(v) / len(v) for n, v in per.items()}
raters = sorted({who for d in docs for who in (d.get("data", d).get("raters") or {})})
print(f"평가자 {len(raters)}명({', '.join(raters)}), 평가된 이름 {len(human)}개")
res = json.load(open(sys.argv[2], encoding="utf-8"))
saju = {}
for c in res["candidates"]:
    if c.get("rank"):
        h = c["input"]["hangul"]; saju[h] = max(saju.get(h, 0), c["rank"]["mean"])
REP = {"상": 80, "중": 55, "하": 25}
print("\n| 설정 | 순위상관 | 좋은 이름 놓침 | 싫은 이름 '상' | 가장 맞는 혼합 w (상관) |\n|---|---|---|---|---|")
for a in sys.argv[3:]:
    k, p = a.split("=", 1); g = json.load(open(p, encoding="utf-8"))
    ns = [n for n in human if n in g and n in saju]
    sc = {n: g[n].get("score", REP[g[n]["grade"]]) for n in ns}
    hs = [human[n] for n in ns]
    rho = spearman(hs, [sc[n] for n in ns])
    miss = sum(1 for n in ns if human[n] >= 4 and g[n]["grade"] == "하")
    wrong = sum(1 for n in ns if human[n] <= 2 and g[n]["grade"] == "상")
    best = max(((w / 10, spearman(hs, [(1 - w / 10) * saju[n] + w / 10 * sc[n] for n in ns])) for w in range(11)), key=lambda x: x[1])
    print(f"| {k} | {rho:.2f} | {miss} | {wrong} | {best[0]:.1f} ({best[1]:.2f}) |")
ns = [n for n in human if n in saju]
print(f"\n참고: 사주 점수만으로 순위상관 {spearman([human[n] for n in ns], [saju[n] for n in ns]):.2f}")
print("\n사람 평균 상위:", " ".join(f"{n}({human[n]:.1f})" for n in sorted(human, key=lambda n: -human[n])[:12]))
