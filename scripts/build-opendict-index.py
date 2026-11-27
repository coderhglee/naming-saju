"""
우리말샘 전체 데이터(XML)에서 이름 검사용 로컬 색인을 만든다. API 호출 없이 scripts/fetch-dict.ts가 이 색인을 쓴다.
usage: python3 -I scripts/build-opendict-index.py <XML 폴더=data/raw/opendict> <출력=data/opendict_everyday.json>
데이터: spellcheck-ko/korean-dict-nikl 저장소의 opendict/*.xml (국립국어원 우리말샘 전체 내려받기, CC BY-SA 2.0 KR)
담는 것: 단위 '어휘', 범주 '일반어', 전문 분야 없음, 어미·접사(앞뒤 하이픈) 제외, 안쪽 '-'·'^'를 지운 표제어가 한글 2~4글자
행: [표제어(원래 표기), 품사('품사 없음'은 ''), 원어, 뜻풀이 첫 문장(태그 제거, 앞 30자), 뜻 번호(target_code)]
"""
import glob, json, os, re, sys, xml.etree.ElementTree as ET

src = sys.argv[1] if len(sys.argv) > 1 else 'data/raw/opendict'
out = sys.argv[2] if len(sys.argv) > 2 else 'data/opendict_everyday.json'
HANGUL = re.compile(r'^[가-힣]{2,4}$')
entries, version, items = {}, '', 0
files = sorted(glob.glob(os.path.join(src, '*.xml')))
if not files: sys.exit(f'XML 없음: {src}')
for f in files:
    for ev, el in ET.iterparse(f, events=('end',)):
        if el.tag == 'lastBuildDate': version = max(version, (el.text or '')[:8])
        if el.tag != 'item': continue
        items += 1
        wi, si = el.find('wordInfo'), el.find('senseInfo')
        w = (wi.findtext('word') or '').strip() if wi is not None else ''
        if (wi is not None and si is not None and wi.findtext('word_unit') == '어휘' and si.findtext('type') == '일반어'
                and si.find('cat_info') is None and not w.startswith('-') and not w.endswith('-')):
            n = re.sub(r'[-^]', '', w)
            if HANGUL.match(n):
                pos = si.findtext('pos') or ''
                origin = ''.join(x.text or '' for x in wi.findall('original_language_info/original_language')) or None
                d = re.sub(r'<[^>]+>|&lt;.*?&gt;', '', si.findtext('definition') or '')
                d = re.split(r'[.。]', d)[0].strip()[:30]
                entries.setdefault(n, []).append([w, '' if pos == '품사 없음' else pos, origin, d, int(el.findtext('target_code'))])
        el.clear()
    print(os.path.basename(f), items, len(entries), flush=True)
for v in entries.values(): v.sort(key=lambda r: r[4])
json.dump({'source': '국립국어원 우리말샘 전체 내려받기(spellcheck-ko/korean-dict-nikl 저장소), CC BY-SA 2.0 KR', 'version': version,
           'filter': "어휘, 일반어, 전문 분야 없음, 어미·접사 제외, 한글 2~4글자", 'entries': entries},
          open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'items {items}, words {len(entries)}, senses {sum(map(len, entries.values()))}, {os.path.getsize(out) / 1e6:.1f}MB → {out}')
