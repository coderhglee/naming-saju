#!/usr/bin/env python3
"""PoC: 작명가 LLM 이름다움 등급을 (A) 거르기만 / (B) 순위 반영 했을 때 상위 결과 비교.
usage: python3 -I scripts/poc-namer-compare.py <result.json> <naturalness.json> [bonus_sang=10] [bonus_jung=0] [top=12]
- 기준: 파이프라인 순위(사주·소리 점수). 이름별로 가장 높은 한자 조합만 본다.
- A: 등급 '하' 제외, 순서는 기준 그대로
- B: 등급 '하' 제외, 점수(rank.mean)에 상 +bonus_sang, 중 +bonus_jung 를 더해 다시 정렬
"""
import json
import sys

res, nat = sys.argv[1], sys.argv[2]
bs = float(sys.argv[3]) if len(sys.argv) > 3 else 10
bj = float(sys.argv[4]) if len(sys.argv) > 4 else 0
top = int(sys.argv[5]) if len(sys.argv) > 5 else 12
r = json.load(open(res, encoding="utf-8"))
g = json.load(open(nat, encoding="utf-8"))
best = {}
for c in r["candidates"]:
    if not c.get("rank"):
        continue
    h = c["input"]["hangul"]
    if h not in best or c["rank"]["position"] < best[h]["rank"]["position"]:
        best[h] = c
rows = sorted(best.values(), key=lambda c: c["rank"]["position"])
grade = lambda c: g.get(c["input"]["hangul"], {}).get("grade", "?")
fmt = lambda c, s: f'{c["input"]["hangul"]}({c["input"]["hanja"]}) {s:.1f} [{grade(c)}]'
print(f"채점된 이름 {len(rows)}개, 등급: " + ", ".join(f"{k} {sum(1 for c in rows if grade(c) == k)}" for k in "상중하?"))
base = [(c, c["rank"]["mean"]) for c in rows]
a = [(c, s) for c, s in base if grade(c) != "하"]
b = sorted(((c, s + (bs if grade(c) == "상" else bj if grade(c) == "중" else 0)) for c, s in a), key=lambda x: -x[1])
print(f"\n{'순위':<4}{'기준(LLM 없음)':<26}{'A 거르기만':<26}B 순위 반영(상 +{bs:g}, 중 +{bj:g})")
for i in range(top):
    cells = [fmt(*lst[i]) if i < len(lst) else "" for lst in (base, a, b)]
    print(f"{i + 1:<4}" + "".join(f"{x:<26}" for x in cells[:2]) + cells[2])
print("\n등급 이유 (B 상위):")
for c, _ in b[:top]:
    h = c["input"]["hangul"]
    print(f"  {h}: {g[h]['grade']} — {g[h]['reason']}")
