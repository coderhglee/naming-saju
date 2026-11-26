#!/usr/bin/env python3
"""작명가 심사 품질 비교: 모델·프롬프트·반복·가산점별로 등급 분포, 일치율, 최종 상위 이름을 본다.
usage: python3 -I scripts/eval-namer.py <작명가 없이 채점한 result.json> <label=grades.json>... [--bonus 10] [--top 10] [--md out.md]
- 일치율: 두 설정이 같은 등급을 준 이름 비율. '하' 일치: 한쪽이라도 '하'를 준 이름 중 둘 다 '하'인 비율
- 상위: '하' 제외 + 상 +bonus 로 다시 정렬한 이름별 최고 한자 조합
"""
import json
import sys
from itertools import combinations

args = sys.argv[1:]
def opt(k, d):
    if k in args:
        i = args.index(k); v = args[i + 1]; del args[i:i + 2]; return v
    return d
bonus = [float(x) for x in opt("--bonus", "10").split(",")]
top = int(opt("--top", "10"))
md_path = opt("--md", "")
res = json.load(open(args[0], encoding="utf-8"))
cfg = {}
for a in args[1:]:
    k, p = a.split("=", 1)
    cfg[k] = json.load(open(p, encoding="utf-8"))
best = {}
for c in res["candidates"]:
    if c.get("rank"):
        h = c["input"]["hangul"]
        if h not in best or c["rank"]["mean"] > best[h]["rank"]["mean"]:
            best[h] = c
out = []
P = out.append
P(f"채점된 이름 {len(best)}개 (사주·소리 점수 기준, 작명가 심사 전)\n")
P("## 등급 분포 (채점된 이름 기준)\n")
P("| 설정 | 상 | 중 | 하 |\n|---|---|---|---|")
for k, g in cfg.items():
    n = {x: sum(1 for h in best if g.get(h, {}).get("grade") == x) for x in "상중하"}
    P(f"| {k} | {n['상']} | {n['중']} | {n['하']} |")
P("\n## 설정 간 일치율 (전체 이름)\n")
P("| 비교 | 같은 등급 | '하' 일치 | '상' 일치 |\n|---|---|---|---|")
for a, b in combinations(cfg, 2):
    ga, gb = cfg[a], cfg[b]
    ns = [n for n in ga if n in gb]
    same = sum(ga[n]["grade"] == gb[n]["grade"] for n in ns) / len(ns)
    def j(x):
        u = [n for n in ns if ga[n]["grade"] == x or gb[n]["grade"] == x]
        return sum(ga[n]["grade"] == x and gb[n]["grade"] == x for n in u) / len(u) if u else 0
    P(f"| {a} vs {b} | {same:.0%} | {j('하'):.0%} | {j('상'):.0%} |")
def ranked(g, bs):
    rows = [(c, c["rank"]["mean"] + (bs if g.get(h, {}).get("grade") == "상" else 0)) for h, c in best.items() if g.get(h, {}).get("grade") != "하"]
    return sorted(rows, key=lambda x: -x[1])
for bs in bonus:
    P(f"\n## 최종 상위 {top} ('하' 제외, 상 +{bs:g})\n")
    keys = list(cfg)
    P("| 순위 | " + " | ".join(keys) + " |\n|" + "---|" * (len(keys) + 1))
    lists = {k: ranked(cfg[k], bs) for k in keys}
    for i in range(top):
        cells = []
        for k in keys:
            if i < len(lists[k]):
                c, s = lists[k][i]; h = c["input"]["hangul"]
                cells.append(f"{h} {cfg[k][h]['grade']}")
            else:
                cells.append("")
        P(f"| {i + 1} | " + " | ".join(cells) + " |")
    tops = {k: {c["input"]["hangul"] for c, _ in lists[k][:top]} for k in keys}
    allv = set.intersection(*tops.values())
    P(f"\n모든 설정의 상위 {top}에 공통으로 든 이름: {', '.join(sorted(allv)) or '없음'}")
votes = {}
for h in best:
    gs = [cfg[k].get(h, {}).get("grade") for k in cfg]
    votes[h] = (gs.count("상"), gs.count("하"))
P(f"\n## 여러 설정이 '상'을 준 이름 ({len(cfg)}개 중 과반)\n")
P(", ".join(f"{h}({v[0]})" for h, v in sorted(votes.items(), key=lambda x: (-x[1][0], x[0])) if v[0] > len(cfg) / 2) or "없음")
text = "\n".join(out)
print(text)
if md_path:
    open(md_path, "w", encoding="utf-8").write(text + "\n")
