#!/usr/bin/env python3
"""data/name_ranks.json(대법원 상위 출생신고 이름 현황 원본) → data/name_ranks.sqlite

테이블
  meta(key, value)                       출처·조회 조건
  totals(year, gender, total, other, partial, fetched_at)
                                         연도·성별 출생신고 합계, 상위 20위 밖 합계(기타), 부분 집계 여부
  ranks(year, gender, rank, name, count, share)
                                         연도·성별 상위 20개. share = count / total
  region_ranks(year, gender, sido, sido_name, rank, name, count, region_total)
                                         연도·성별·시도별 상위 20개 (data/name_ranks_region.json, 있을 때만)
  regions(sido, sido_name)
뷰
  name_history(name, gender, year, rank, count, share)
실행: python3 -I scripts/build-name-ranks-db.py
"""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "name_ranks.json"
REGION_SRC = ROOT / "data" / "name_ranks_region.json"
OUT = ROOT / "data" / "name_ranks.sqlite"


def main() -> int:
    d = json.loads(SRC.read_text(encoding="utf-8"))
    partial_years = {max(r["year"] for r in d["results"])}
    tmp = OUT.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    con.executescript("""
    CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE totals(year INTEGER, gender TEXT CHECK(gender IN ('M','F')), total INTEGER NOT NULL,
      other INTEGER NOT NULL, partial INTEGER NOT NULL, fetched_at TEXT NOT NULL, PRIMARY KEY(year, gender));
    CREATE TABLE ranks(year INTEGER, gender TEXT CHECK(gender IN ('M','F')), rank INTEGER NOT NULL, name TEXT NOT NULL,
      count INTEGER NOT NULL, share REAL NOT NULL, PRIMARY KEY(year, gender, name));
    CREATE INDEX ranks_name ON ranks(name);
    CREATE VIEW name_history AS SELECT name, gender, year, rank, count, share FROM ranks ORDER BY name, gender, year;
    CREATE TABLE regions(sido TEXT PRIMARY KEY, sido_name TEXT NOT NULL);
    CREATE TABLE region_ranks(year INTEGER, gender TEXT CHECK(gender IN ('M','F')), sido TEXT NOT NULL, rank INTEGER NOT NULL,
      name TEXT NOT NULL, count INTEGER NOT NULL, region_total INTEGER NOT NULL, PRIMARY KEY(year, gender, sido, name));
    CREATE INDEX region_ranks_name ON region_ranks(name);
    CREATE TABLE region_queries(year INTEGER, gender TEXT, sido TEXT, rows INTEGER NOT NULL, fetched_at TEXT NOT NULL,
      PRIMARY KEY(year, gender, sido));
    """)
    for k in ("title", "schemaVersion"):
        con.execute("INSERT INTO meta VALUES (?, ?)", (k, str(d[k])))
    con.execute("INSERT INTO meta VALUES ('source', ?)", (json.dumps(d["source"], ensure_ascii=False),))
    con.execute("INSERT INTO meta VALUES ('query', ?)", (json.dumps(d["query"], ensure_ascii=False),))
    g = {"1": "M", "2": "F"}
    for r in d["results"]:
        rows = r["rows"]
        top = [x for x in rows if x["name"] != "기타"]
        other = sum(x["count"] for x in rows if x["name"] == "기타")
        total = sum(x["count"] for x in rows)
        if len(top) != 20 or total <= 0:
            print(f"invalid result {r['year']} {r['gender']}", file=sys.stderr)
            return 1
        con.execute("INSERT INTO totals VALUES (?,?,?,?,?,?)",
                    (r["year"], g[r["gender"]], total, other, int(r["year"] in partial_years), r["fetchedAt"]))
        for x in top:
            con.execute("INSERT INTO ranks VALUES (?,?,?,?,?,?)",
                        (r["year"], g[r["gender"]], x["rank"], x["name"], x["count"], round(x["count"] / total, 6)))
    if REGION_SRC.exists():
        rd = json.loads(REGION_SRC.read_text(encoding="utf-8"))
        con.execute("INSERT INTO meta VALUES ('region_source', ?)", (json.dumps(rd["source"], ensure_ascii=False),))
        con.execute("INSERT INTO meta VALUES ('region_query', ?)", (json.dumps(rd["query"], ensure_ascii=False),))
        for code, nm in rd["regions"].items():
            con.execute("INSERT INTO regions VALUES (?, ?)", (code, nm))
        for r in rd["results"]:
            if r.get("err") or r.get("status") != 200 or r["rows"] is None:
                print(f"failed region query {r['year']} {r['gender']} {r['sido']}", file=sys.stderr)
                return 1
            rows = r["rows"]
            total = sum(x["count"] for x in rows)
            con.execute("INSERT INTO region_queries VALUES (?,?,?,?,?)", (r["year"], g[r["gender"]], r["sido"], len(rows), r["fetchedAt"]))
            for x in rows:
                if x["name"] == "기타":
                    continue
                con.execute("INSERT INTO region_ranks VALUES (?,?,?,?,?,?,?)",
                            (r["year"], g[r["gender"]], r["sido"], x["rank"], x["name"], x["count"], total))
    con.commit()
    con.close()
    tmp.replace(OUT)
    print(f"{OUT.name}: {len(d['results'])} year-gender results")
    return 0


if __name__ == "__main__":
    sys.exit(main())
