"""
sim-hanja.py 결과로 한자 짝 고르기 품질을 집계한다.
usage: python3 scripts/eval-hanja-sim.py <sim폴더> [--model opus]
비교군
- A1: 작명가가 가장 먼저 든 짝(뜻만 본 1순위)
- A3: 작명가 짝 앞 3개 중 채점 1위(짝을 3개까지 받던 때를 흉내)
- A : 작명가 짝 5개 중 채점 1위(지금 방식, 리포트에 나가는 한자)
- B : 사주 적합도 상위 3자씩 조합해 채점 1위(뜻은 자동 경고만)
지표: 최종 점수(rank mean), 블라인드 뜻 심사(1~5, 어느 방식인지 숨김), 2점 이하 비율, 글자 쏠림, 검증 실패·재질의
"""
import glob, json, os, random, statistics as st, subprocess, sys
from collections import Counter

sim = sys.argv[1]
model = sys.argv[sys.argv.index('--model') + 1] if '--model' in sys.argv else 'opus'
dirs = sorted(d for d in glob.glob(os.path.join(sim, 'sim*')) if os.path.exists(os.path.join(d, 'baseline', 'result.json')))

def ranked(path):
    r = json.load(open(path))
    return [c for c in r['candidates'] if c.get('rank')], r

rows, items, seen = [], [], {}
rnd = random.Random(11)
def item(sex, name, c):
    key = (sex, name, c['input']['hanja'])
    if key not in seen:
        seen[key] = f'x{len(seen) + 1:04d}'
        items.append({'id': seen[key], 'sex': sex, 'name': name, 'hanja': c['input']['hanja'],
                      'chars': [{'hanja': m['char'], 'meaning': m['meaning']} for m in c.get('meanings', [])]})
    return seen[key]

meta = []
for d in dirs:
    inp = json.load(open(os.path.join(d, 'input.json')))
    sex = 'F' if inp['gender'] == '여' else 'M'
    A, ar = ranked(os.path.join(d, 'result.json'))
    B, _ = ranked(os.path.join(d, 'baseline', 'result.json'))
    pairs = json.load(open(os.path.join(d, 'hanja-pairs.json')))
    order = {}
    for p in pairs: order.setdefault(p['hangul'], []).append(p['hanja'])
    kept = [x for x in open(os.path.join(d, 'names-kept.txt')).read().split('\n') if x]
    meta.append({'sim': os.path.basename(d), 'sex': sex, 'surname': inp['surname']['hangul'], 'kept': len(kept),
                 'pairs': len(pairs), 'ranked_names': len({c['input']['hangul'] for c in A}),
                 'top5': [], 'cands': len(ar['candidates'])})
    byA, byB = {}, {}
    for c in A: byA.setdefault(c['input']['hangul'], {})[c['input']['hanja']] = c
    for c in B: byB.setdefault(c['input']['hangul'], []).append(c)
    best = lambda cs: max(cs, key=lambda c: c['rank']['mean'])
    for name, hz in byA.items():
        if name not in byB: continue
        ordered = [hz[h] for h in order.get(name, []) if h in hz]
        if not ordered: continue
        a, a1, a3, b = best(ordered), ordered[0], best(ordered[:3]), best(byB[name])
        rows.append({'sim': meta[-1]['sim'], 'sex': sex, 'name': name, 'n_pairs': len(order[name]),
                     'A': (a['input']['hanja'], a['rank']['mean'], item(sex, name, a)),
                     'A1': (a1['input']['hanja'], a1['rank']['mean'], item(sex, name, a1)),
                     'A3': (a3['input']['hanja'], a3['rank']['mean'], item(sex, name, a3)),
                     'B': (b['input']['hanja'], b['rank']['mean'], item(sex, name, b))})
    tops = sorted(A, key=lambda c: c['rank']['position'])
    seen_n = []
    for c in tops:
        if c['input']['hangul'] not in seen_n: seen_n.append(c['input']['hangul']); meta[-1]['top5'].append(c['input']['hangul'] + ' ' + c['input']['hanja'])
        if len(seen_n) == 5: break

rnd.shuffle(items)
ip, op = os.path.join(sim, 'judge-items.json'), os.path.join(sim, 'judge.json')
json.dump(items, open(ip, 'w'), ensure_ascii=False, indent=1)
print(subprocess.run(['npx', 'tsx', 'scripts/llm-judge-hanja.ts', ip, op, '--model', model], check=True, capture_output=True, text=True).stdout.strip())
judge = json.load(open(op))

# 검증 기록: 이번 sim에서 쓴 hanja-pairs 실행
runs = []
for f in glob.glob('private/llm-runs/hanja-pairs-*.json'):
    r = json.load(open(f))
    if any(set(r['input']['names']) == set(x for x in open(os.path.join(d, 'names-kept.txt')).read().split('\n') if x) for d in dirs):
        runs.append(r)

def stat(key):
    sc = [judge[r[key][2]]['score'] for r in rows]
    fs = [r[key][1] for r in rows]
    chars = Counter(ch for r in rows for ch in r[key][0])
    top = chars.most_common(3)
    return {'뜻 평균': round(st.mean(sc), 2), '뜻 2점 이하': f"{sum(s <= 2 for s in sc)}/{len(sc)}", '뜻 5점': f"{sum(s == 5 for s in sc)}/{len(sc)}",
            '최종 점수 평균': round(st.mean(fs), 1), '서로 다른 글자 수': len(chars),
            '가장 많이 쓴 글자': ', '.join(f'{c} {n}회' for c, n in top)}

out = []
out.append(f'# 한자 짝 고르기 시뮬레이션 ({len(dirs)}회, 임의 신청서)\n')
out.append('| sim | 성별 | 성 | 심사 통과 | 짝 수 | 채점된 이름 | 상위 5 |\n|---|---|---|---|---|---|---|')
for m in meta: out.append(f"| {m['sim']} | {m['sex']} | {m['surname']} | {m['kept']} | {m['pairs']} | {m['ranked_names']} | {' / '.join(m['top5'])} |")
out.append(f"\n비교한 이름 {len(rows)}개 (두 방식 모두 채점된 이름). 이름당 짝 평균 {st.mean(r['n_pairs'] for r in rows):.2f}개, 5개 {sum(r['n_pairs'] == 5 for r in rows)}개, 1개 {sum(r['n_pairs'] == 1 for r in rows)}개\n")
labels = {'A1': '작명가 1순위 짝', 'A3': '짝 앞 3개 중 채점 1위', 'A': '짝 5개 중 채점 1위(지금)', 'B': '사주 우선(비교군)'}
S = {k: stat(k) for k in labels}
keys = list(S['A'].keys())
out.append('| 지표 | ' + ' | '.join(labels.values()) + ' |\n|---|' + '---|' * len(labels))
for k in keys: out.append(f'| {k} | ' + ' | '.join(str(S[l][k]) for l in labels) + ' |')
d53 = [r['A'][1] - r['A3'][1] for r in rows]
dab = [r['A'][1] - r['B'][1] for r in rows]
out.append(f"\n- 짝 5개로 늘려 오른 점수: 평균 +{st.mean(d53):.2f}, 바뀐 이름 {sum(x > 0 for x in d53)}/{len(rows)}")
out.append(f"- 사주 우선 대비 점수 차: 평균 {st.mean(dab):+.2f}, 중앙값 {st.median(dab):+.2f}, 5점 넘게 낮은 이름 {sum(x < -5 for x in dab)}/{len(rows)}")
same = sum(r['A'][0] == r['B'][0] for r in rows)
out.append(f"- 두 방식이 같은 한자를 고른 이름: {same}/{len(rows)}")
wins = sum(judge[r['A'][2]]['score'] > judge[r['B'][2]]['score'] for r in rows)
loss = sum(judge[r['A'][2]]['score'] < judge[r['B'][2]]['score'] for r in rows)
out.append(f"- 뜻 심사 맞대결(지금 vs 사주 우선): 이김 {wins}, 짐 {loss}, 같음 {len(rows) - wins - loss}")
out.append(f"- 작명가 실행 {len(runs)}회, 첫 응답 검증 실패 후 재질의 {sum(1 for r in runs if r.get('repairs'))}회, 최종 검증 실패 {sum(1 for r in runs if r['problems'])}회")
low = [r for r in rows if judge[r['A'][2]]['score'] <= 2]
if low:
    out.append('\n지금 방식에서 뜻 2점 이하:')
    for r in low: out.append(f"- {r['sim']} {r['name']} {r['A'][0]}: {judge[r['A'][2]]['reason']}")
bl = sorted(rows, key=lambda r: judge[r['B'][2]]['score'])[:8]
out.append('\n사주 우선에서 뜻 점수가 낮은 예:')
for r in bl: out.append(f"- {r['name']} {r['B'][0]} ({judge[r['B'][2]]['score']}점: {judge[r['B'][2]]['reason']}) → 지금 {r['A'][0]} ({judge[r['A'][2]]['score']}점)")
open(os.path.join(sim, 'summary.md'), 'w').write('\n'.join(out) + '\n')
json.dump(rows, open(os.path.join(sim, 'rows.json'), 'w'), ensure_ascii=False, indent=1)
print('\n'.join(out))
