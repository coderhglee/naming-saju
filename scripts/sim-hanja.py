"""
임의 신청서로 리포트 생성을 여러 번 돌리고, 비교용 '사주 우선 한자' 결과도 만든다.
usage: python3 scripts/sim-hanja.py <출력폴더> [개수=10] [seed=7] [동시실행=3]
- 신청서: 성(흔한 성 10개)·성별·출생 일시(2026~2027)·시도를 seed로 무작위. 부모·피할 이름 없음(실존 인물 아님).
- 각 폴더: input.json, make-report 결과 전체, baseline/(같은 통과 이름에 사주 적합도 상위 3자씩 조합해 채점한 결과)
- 사전 조회는 make-report 안에서 심사를 통과한 이름만 한다(fetch-dict가 저장할 때 디스크 내용과 합쳐 동시 실행에도 안전).
"""
import json, os, random, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

out = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 10
seed = int(sys.argv[3]) if len(sys.argv) > 3 else 7; par = int(sys.argv[4]) if len(sys.argv) > 4 else 3
rnd = random.Random(seed)
SURNAMES = [('김', '金', '김해'), ('이', '李', '전주'), ('박', '朴', '밀양'), ('최', '崔', '경주'), ('정', '鄭', '동래'),
            ('강', '姜', '진주'), ('조', '趙', '한양'), ('윤', '尹', '파평'), ('장', '張', '인동'), ('임', '林', '나주')]
REGIONS = [('서울', 127), ('부산', 129), ('대구', 129), ('인천', 127), ('대전', 127), ('경기', 127), ('경상남도', 128), ('제주', 127)]

def tsx(*a, **kw):
    return subprocess.run(['npx', 'tsx', *a], check=True, capture_output=True, text=True, **kw).stdout.strip()

os.makedirs(out, exist_ok=True)
sims = []
for i in range(n):
    sur = SURNAMES[i % len(SURNAMES)]
    reg = rnd.choice(REGIONS)
    d = {'birth': {'calendar': 'solar', 'year': rnd.choice([2026, 2027]), 'month': rnd.randint(1, 12), 'day': rnd.randint(1, 28),
                   'hour': rnd.randint(0, 23), 'minute': rnd.choice([0, 15, 30, 45]), 'longitude': reg[1]},
         'gender': '여' if i % 2 == 0 else '남', 'birthOrder': '첫째',
         'surname': {'hangul': sur[0], 'hanja': sur[1], 'bongwan': sur[2]}, 'parents': [], 'avoid': [],
         'options': {'excludePopular': {'recentYears': 19, 'maxRank': 20}, 'excludeSimilar': True, 'excludeWords': True},
         'candidates': [], 'region': reg[0]}
    dd = os.path.join(out, f'sim{i + 1:02d}')
    os.makedirs(dd, exist_ok=True)
    json.dump(d, open(os.path.join(dd, 'input.json'), 'w'), ensure_ascii=False, indent=1)
    sims.append(dd)

def one(dd):
    inp = os.path.join(dd, 'input.json')
    if not os.path.exists(os.path.join(dd, 'result.json')):
        tsx('scripts/make-report.ts', inp, dd)
    # 비교군: 같은 통과 이름, 음절마다 사주 적합도 상위 3자(뜻은 자동 경고만) → 같은 채점
    b = os.path.join(dd, 'baseline'); os.makedirs(b, exist_ok=True)
    tsx('scripts/suggest-hanja.ts', os.path.join(dd, 'input-base.json'), os.path.join(dd, 'names-kept.txt'), os.path.join(b, 'input-scored.json'), '3')
    fin = json.load(open(os.path.join(dd, 'input-final.json')))
    sc = json.load(open(os.path.join(b, 'input-scored.json')))
    sc.pop('_generated', None)
    sc['namerGrades'] = fin.get('namerGrades'); sc['options'] = fin['options']
    json.dump(sc, open(os.path.join(b, 'input-final.json'), 'w'), ensure_ascii=False, indent=1)
    tsx('src/cli.ts', os.path.join(b, 'input-final.json'), os.path.join(b, 'report.html'), '--json', os.path.join(b, 'result.json'))
    return dd

with ThreadPoolExecutor(par) as ex:
    for dd in ex.map(one, sims):
        print('done', dd, flush=True)
