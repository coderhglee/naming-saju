#!/usr/bin/env python3
"""DB(data/name_ranks.sqlite)에서 이름 후보 목록과 출처를 만든다.

후보 = 시도별 상위 20위에 든 이름(since 연도 이후) − 전국 상위 20위에 든 적 있는 이름(--keep-national 이 없으면)
집계가 500건 미만인 시도·연도(행정구역 개편 잔여분)는 src/data/name-ranks.ts MIN_REGION_TOTAL과 같은 기준으로 뺀다.
이름이 아닌 기록(예: "명 미정"), 한글 1~3음절이 아닌 값은 거른다.
usage: python3 -I scripts/names-from-db.py --gender F --since 2017 --out-names private/names-db.txt --out-sources private/names-db-sources.json
"""
import argparse
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--gender", choices=["F", "M"], required=True)
    ap.add_argument("--since", type=int, default=2017)
    ap.add_argument("--keep-national", action="store_true")
    ap.add_argument("--out-names", required=True)
    ap.add_argument("--out-sources", required=True)
    a = ap.parse_args()
    con = sqlite3.connect(ROOT / "data" / "name_ranks.sqlite")
    rows = con.execute("""
      SELECT r.name, r.year, g.sido_name, r.rank FROM region_ranks r JOIN regions g ON g.sido = r.sido
      WHERE r.gender = ? AND r.year >= ? AND r.region_total >= 500 ORDER BY r.name, r.rank, r.year DESC""", (a.gender, a.since)).fetchall()
    national = {n for (n,) in con.execute("SELECT DISTINCT name FROM ranks WHERE gender = ?", (a.gender,))}
    by = {}
    for name, year, sido, rank in rows:
        if not re.fullmatch(r"[가-힣]{1,3}", name):
            continue
        if not a.keep_national and name in national:
            continue
        by.setdefault(name, []).append((rank, -year, sido))
    sources = {}
    for name, hits in by.items():
        rank, ny, sido = sorted(hits)[0]
        more = f" 외 {len(hits) - 1}회" if len(hits) > 1 else ""
        sources[name] = f"대법원 통계: {-ny}년 {sido} {rank}위{more}"
    names = sorted(sources, key=lambda n: (-len(by[n]), n))
    Path(a.out_names).write_text("\n".join(names) + "\n", encoding="utf-8")
    Path(a.out_sources).write_text(json.dumps(sources, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(names)} names (gender {a.gender}, since {a.since}, national top-20 {'kept' if a.keep_national else 'excluded'})")


if __name__ == "__main__":
    main()
