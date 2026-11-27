# 성명학 작명 리포트 생성기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 신청서 JSON(출생일시·성씨·돌림자·피할 이름·이름 후보)을 받아 용희신 도출, 후보 검사, 기준 A/B 채점, 근거가 붙은 HTML 리포트를 결정론으로 만드는 CLI.

**Architecture:** 순수 함수 모듈의 파이프라인. `saju/`가 원국과 용희신 세트를, `name/`이 후보별 검사와 점수를 계산하고, `report/`가 결과 JSON을 HTML로 바꾼다. LLM은 `llm/`의 경계 모듈로만 들어온다. 후보 제안은 입력 파일로 받고, 서술 문장은 검증기를 통과해야 리포트에 실린다.

**Tech Stack:** Node 20+, TypeScript 5 (ESM), vitest, tsx, `manseryeok@2.0.0`(yhj1024, 주력), `@fullstackfamily/manseryeok@1.3.0`(urstory, 교차검증). 런타임 외부 API 호출 없음.

**Spec:** `docs/2026-11-26-naming-report-design.md` (규칙 상세: `data/lee2019_yongsin_rules.md`, `data/lee2017a_rules.md`)

## Global Constraints

- 같은 입력이면 결과 JSON이 바이트 단위로 같아야 한다. `Date.now()`·난수·객체 키 순서에 의존하지 않는다(출력 직전 키 정렬).
- 모든 판정 객체에 `source`(예: `"이재승 2019 p.118"`)를 붙인다. 논문이 수치를 주지 않은 값은 `interpretive: true`로 표시하고 리포트에 "해석값"으로 보인다.
- 오행 표기는 한자 `木 火 土 金 水`, 천간·지지는 한자로 통일한다(라이브러리의 한글 출력은 경계에서 변환).
- 자시: 정자시. yhj1024 `dayBoundary: 'jasi'`. 진태양시 보정 후 23:00–24:00이면 `JASI_NOTE` 표시만 한다.
- 진태양시: 경도 기본 127.0, 균시차·과거 표준시·서머타임 보정 적용(yhj1024 기본값).
- LLM으로 보내는 데이터에 생년월일시, 부모·형제·피할 이름을 넣지 않는다.
- 리포트에 논문 원문 문장을 싣지 않는다. 데이터 파일의 `raw`·`label` 원문 칸은 읽지 않는다.
- 역할 가중치: 용신 1.0, 희신 0.7, 길신 0.4, 한신 0, 구신 −0.5, 기신 −1.0.
- 부수 강약 가중치: 強 1.0, 中·中(무표기) 0.7, 弱 0.4, weak_or_unclear 0.2, unclear·missing_in_paper 0.
- 기준 B 총점 = 0.4·S_eum + 0.4·S_ja + 0.2·S_bae. 여러 용희신 세트의 정렬 키는 세트별 총점의 최솟값, 동점이면 평균.

## Review Focus

1. 음력 윤달 생일 입력 → 윤달로 변환된 양력 날짜로 원국을 계산해야 한다 (Task 2 테스트 추가).
2. 인명용 목록에 없는 글자, 법원 내부 코드 글자(姬 등) → 크래시 없이 탈락 또는 "확인 불가" 경고 (Task 10 테스트 추가).
3. 외자 이름(성+1자), 복성(南宮) → 음오행·4격·배열 점수가 정의대로 계산되어야 한다 (Task 7·9 테스트 추가).
4. 받침 있는 성 뒤 연음·비음화(박나리 → 방나리, 김은우 → 기므누) → 피할 이름 발음 비교에 반영 (Task 10 테스트 추가).
5. 모든 후보가 탈락 → 리포트가 탈락 사유 목록과 함께 정상 생성 (Task 13 테스트 추가).

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts
scripts/build-unihan.ts        Unihan.zip → data/unihan_min.json (kRSUnicode, kTotalStrokes)
src/types.ts                   공유 타입
src/data/load.ts               CSV/JSON 로더 (인명용 한자, 214부수, unihan_min)
src/saju/elements.ts           간지 오행, 지장간, 십성 관계, 상생·상극
src/saju/pillars.ts            만세력 래퍼, 교차검증, 자시·절입 경고
src/saju/quantify.ts           표 2 계량화, 4단계
src/saju/naegyeok.ts           통근, 내격 확인
src/saju/johu.ts               조후 대상·충족 판정
src/saju/gyeokguk.ts           격 판정, 격국용신
src/saju/yongsin.ts            억부·조후·통관·격국 → YongsinSet[]
src/saju/hapchung.ts           합충 감지, 민감도
src/saju/jonggyeok.ts          종격 신호, 참고 용신
src/name/hangul.ts             자모 분해
src/name/eumohaeng.ts          음오행 점수
src/name/jawon.ts              자원오행
src/name/strokes.ts            원획, 4격, 81수리, 수리오행, 초성 배열 (기준 A)
src/name/pronounce.ts          표준발음 변환
src/name/checks.ts             탈락·경고 검사
src/name/score.ts              기준 B 점수, 정렬
src/llm/boundary.ts            LLM 페이로드, 서술 검증
src/report/html.ts             HTML 렌더링
src/pipeline.ts                전체 실행
src/cli.ts                     `npx tsx src/cli.ts input.json out.html`
tests/...                      모듈별 테스트, tests/fixtures/
```

---

### Task 1: 프로젝트 골격, 공유 타입, 데이터 로더

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `src/types.ts`, `src/data/load.ts`, `scripts/build-unihan.ts`, `src/saju/elements.ts`
- Test: `tests/data/load.test.ts`, `tests/saju/elements.test.ts`

**Interfaces:**
- Produces:
  - `type Element = '木'|'火'|'土'|'金'|'水'`, `type Stem` (甲…癸), `type Branch` (子…亥)
  - `interface Pillar { stem: Stem; branch: Branch }`, `interface Pillars { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }`
  - `type Group = '비겁'|'인성'|'식상'|'재성'|'관성'`, `type Role = '용신'|'희신'|'길신'|'한신'|'구신'|'기신'`
  - `interface Note { code: string; message: string; source?: string; interpretive?: boolean }`
  - `interface YongsinSet { id: string; label: string; roles: Record<Element, Role>; basis: Note[] }`
  - `interface InmyeongEntry { hanja: string; readings: string[]; status: 'ok'|'court_db_nonstandard_code' }`
  - `loadInmyeong(): Map<string, InmyeongEntry>`, `loadRadicals(): Map<number, RadicalEntry>` where `RadicalEntry { no: number; ohaeng: Element[]; strength: string; status: string }`, `loadUnihan(): Map<string, { radical: number; residual: number; total: number }>`
  - `elements.ts`: `STEM_EL: Record<Stem, Element>`, `BRANCH_EL: Record<Branch, Element>`, `HIDDEN: Record<Branch, Stem[]>` (여기·중기·정기 순, 종격 논문 각주 16), `generates(a: Element): Element`, `controls(a: Element): Element`, `groupOf(dayEl: Element, el: Element): Group`, `elementOf(dayEl: Element, g: Group): Element`, `isYang(s: Stem): boolean`

- [ ] **Step 1: 초기화** — `git init`, `npm init -y`, `npm i -E manseryeok@2.0.0 @fullstackfamily/manseryeok@1.3.0`, `npm i -D -E typescript tsx vitest @types/node`. `package.json`에 `"type": "module"`, scripts `test: vitest run`, `build:unihan: tsx scripts/build-unihan.ts`.
- [ ] **Step 2: `scripts/build-unihan.ts`** — `https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip`을 `data/raw/`(gitignore)에 받아 `Unihan_IRGSources.txt`의 `kRSUnicode`·`kTotalStrokes`만 뽑는다. `data/inmyeong_hanja.csv`에 있는 글자만 `data/unihan_min.json`에 `{char: {radical, residual, total}}`로 저장한다. `kRSUnicode`의 첫 값만 쓰고, `'`·`''` 표기(간체 부수)는 제거한다. 실행: `npm run build:unihan`.
- [ ] **Step 3: 실패하는 테스트 작성**

```ts
// tests/data/load.test.ts
test('인명용 한자: 재조회 누락분과 내부코드 복원분', () => {
  const m = loadInmyeong();
  expect(m.size).toBe(9099);
  expect(m.get('弩')?.readings).toContain('노');
  expect(m.get('冕')?.status).toBe('court_db_nonstandard_code');
});
test('214부수', () => {
  const r = loadRadicals();
  expect(r.size).toBe(214);
  expect(r.get(85)).toMatchObject({ ohaeng: ['水'], strength: '強' });
  expect(r.get(9)?.ohaeng).toEqual(['火']);          // 人
  expect(r.get(99)?.status).toBe('missing_in_paper'); // 甘
});
test('unihan 원획 재료', () => {
  expect(loadUnihan().get('洪')).toMatchObject({ radical: 85, residual: 6 });
});
// tests/saju/elements.test.ts
test('지장간과 십성', () => {
  expect(HIDDEN['申']).toEqual(['戊','壬','庚']);
  expect(HIDDEN['子']).toEqual(['壬','癸']);
  expect(groupOf('水','金')).toBe('인성');
  expect(elementOf('木','관성')).toBe('金');
});
```

- [ ] **Step 4: 실행해 실패 확인** — `npx vitest run tests/data tests/saju/elements.test.ts` → FAIL (모듈 없음)
- [ ] **Step 5: 구현** — CSV는 `utf-8-sig` BOM 제거 후 직접 파싱(따옴표 포함 필드 처리). radical CSV의 `ohaeng`은 `/`로 분리.
- [ ] **Step 6: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 7: Commit** — `git add -A && git commit -m "chore: scaffold, shared types, data loaders"`

### Task 2: 만세력 래퍼와 교차검증

**Files:**
- Create: `src/saju/pillars.ts`
- Test: `tests/saju/pillars.test.ts`, `tests/fixtures/` (없음, 데이터 파일 직접 사용)

**Interfaces:**
- Consumes: `Pillars`, `Note` (Task 1)
- Produces: `interface BirthInput { calendar: 'solar'|'lunar'; year: number; month: number; day: number; hour: number; minute: number; isLeapMonth?: boolean; longitude?: number }`, `interface PillarResult { pillars: Pillars; correctedTime: { hour: number; minute: number }; notes: Note[] }`, `computePillars(b: BirthInput): PillarResult`

- [ ] **Step 1: 라이브러리 옵션 확인** — 두 라이브러리의 `d.ts`를 읽어 다음을 확인하고 결과를 `src/saju/pillars.ts` 맨 위 주석에 적는다: yhj1024 `calculateFourPillars`의 `trueSolarTime.longitude`·`dayBoundary: 'jasi'`·`isLunar`·`isLeapMonth`, 한자 출력(`toHanjaObject`). urstory `calculateSaju`의 `clock: 'korea-legal'`·`longitude`·`equationOfTime`·자시 처리. urstory에 정자시 옵션이 없으면 교차검증은 연·월·시주 3개만 비교한다(설계 11장).
- [ ] **Step 2: 실패하는 테스트 작성**

```ts
const L19 = JSON.parse(readFileSync('data/lee2019_test_cases.json','utf8'));
const JG = JSON.parse(readFileSync('data/lee2018_jonggyeok_cases.json','utf8'));
const BR_MID: Record<string, number> = { 子:0, 丑:2, 寅:4, 卯:6, 辰:8, 巳:10, 午:12, 未:14, 申:16, 酉:18, 戌:20, 亥:22 };
test.each(L19)('이재승 2019 $id 간지', (c) => {
  const [d, t] = c.solar_datetime.split(' '); const [y, m, day] = d.split('-').map(Number);
  const r = computePillars({ calendar:'solar', year:y, month:m, day, hour: parseInt(t), minute: 0 });
  expect(toStrings(r.pillars)).toEqual(c.pillars_ymdh);   // ['戊戌','己未','壬子','庚子']
});
test.each(JG)('종격 2018 $id 간지 (시는 지지 중앙 + 30분)', (c) => {
  const lunar = c.birth.startsWith('음력');
  const [y, m, day] = c.birth.split(' ')[1].split('-').map(Number);
  const br = c.birth.split(' ')[2][0];
  const r = computePillars({ calendar: lunar ? 'lunar':'solar', year:y, month:m, day, hour: BR_MID[br], minute: 30 });
  expect(toStrings(r.pillars)).toEqual(c.pillars_ymdh);
});
test('정자시: 보정 후 23시대는 다음 날 일주 + JASI_NOTE', () => {
  const r = computePillars({ calendar:'solar', year:2024, month:3, day:10, hour:23, minute:59 }); // 경도 −32분, 균시차 약 −10분 → 약 23:17
  expect(r.correctedTime.hour).toBe(23);
  expect(r.pillars.day).toEqual({ stem:'甲', branch:'戌' });
  expect(r.notes.map(n => n.code)).toContain('JASI_NOTE');
});
test('윤달 음력 입력', () => {   // Review Focus 1
  const a = computePillars({ calendar:'lunar', year:2020, month:4, day:1, isLeapMonth:true, hour:12, minute:30 });
  const b = computePillars({ calendar:'solar', year:2020, month:5, day:23, hour:12, minute:30 });
  expect(a.pillars).toEqual(b.pillars);
});
test('절입 ±2시간이면 JEOLIP_BOUNDARY', () => {
  const r = computePillars({ calendar:'solar', year:2024, month:2, day:4, hour:18, minute:0 }); // 입춘 17:27
  expect(r.notes.map(n => n.code)).toContain('JEOLIP_BOUNDARY');
});
```
`toStrings(p: Pillars): string[]`는 `pillars.ts`에서 export한다.

- [ ] **Step 3: 실패 확인** — `npx vitest run tests/saju/pillars.test.ts` → FAIL
- [ ] **Step 4: 구현** — yhj1024 결과를 한자 `Pillars`로 변환. urstory 결과와 비교해 다르면 `Note{code:'MANSE_MISMATCH', message: 두 결과}`. 절입 경계는 yhj1024 `getSolarTermsOfYear`(절 12개만)로 출생 순간과의 차이를 계산. 23:00–24:00이면 `JASI_NOTE`(source `"정자시, 설계 9장"`, interpretive true).
- [ ] **Step 5: 통과 확인.** 논문 간지와 다르면 라이브러리 오류가 아니라 논문 표기 문제일 수 있다. 그 경우 테스트를 고치지 말고 해당 id와 두 결과를 보고한다.
- [ ] **Step 6: Commit** — `feat(saju): pillars with cross-check and jasi/jeolip notes`

### Task 3: 계량화와 4단계

**Files:** Create `src/saju/quantify.ts` / Test `tests/saju/quantify.test.ts`

**Interfaces:**
- Consumes: `Pillars`, `elements.ts`
- Produces: `type Stage = '신약'|'중화신약'|'중화신강'|'신강'`, `interface Quant { byElement: Record<Element, number>; byGroup: Record<Group, number>; support: number; stage: Stage; positions: { pos: PosKey; el: Element; weight: number }[] }`, `type PosKey = 'ys'|'yb'|'ms'|'mb'|'ds'|'db'|'hs'|'hb'`, `WEIGHTS: Record<PosKey, number>` = `{ys:5,yb:9,ms:10,mb:30,ds:20,db:21,hs:10,hb:15}`, `quantify(p: Pillars, override?: Partial<Record<PosKey, Element>>): Quant`
- `byGroup['비겁']`은 일간 20을 포함한다. `support = byGroup.비겁 + byGroup.인성`. 경계: ≤45 신약, ≤60 중화신약, ≤75 중화신강, 그 외 신강. `override`는 Task 7 민감도 검사용.

- [ ] **Step 1: 실패하는 테스트** — `data/lee2019_test_cases.json` 11건 각각에 대해 `quantify(fromStrings(c.pillars_ymdh))`의 `support`·`stage`가 `c.recomputed.합`·`c.recomputed.단계`와 같고, `byElement`가 `c.recomputed.원소`와 같다. 추가로 예4: `byGroup.비겁 === 20`(未 지장간 乙 미반영).
- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: Commit** — `feat(saju): lee2019 quantification`

### Task 4: 통근·내격 확인과 조후 판정

**Files:** Create `src/saju/naegyeok.ts`, `src/saju/johu.ts` / Test `tests/saju/naegyeok.test.ts`, `tests/saju/johu.test.ts`

**Interfaces:**
- Consumes: `Pillars`, `Quant`, `HIDDEN`
- Produces:
  - `hasRoot(p: Pillars, el: Element): boolean` — 네 지지 중 하나라도 지장간 중기·정기에 `el` 천간이 있으면 true. 戊·己는 지장간 중기·정기의 火도 뿌리로 본다(종격 논문 각주 17).
  - `checkNaegyeok(p: Pillars, q: Quant): { naegyeok: boolean; note: Note }` — 신약(≤60)이면 일간 오행 또는 인성 오행에 `hasRoot`. 신강(≥61)이면 식상·재성·관성 중 하나가 지지 본기에 있거나 `hasRoot`.
  - `interface JohuResult { target: 'hanseup'|'nanjo'|null; satisfied: boolean | null; yongsin: Element[]; goodBranches: Branch[]; notes: Note[] }`, `judgeJohu(p: Pillars, q: Quant): JohuResult`
- 조후 규칙은 `data/lee2019_yongsin_rules.md` 5절 그대로. 한습 기준(난조는 火→水, 木→金, 亥子丑→巳午未):
  1. 火 합 ≥ 기준치 → 충족
  2. 火 > 木 그리고 (木+火, 일간 제외) ≥ 기준치 그리고 근거리 木生火 → 충족
  3. 火 < 木 그리고 木이 일간 제외 오행 중 최대 → 충족
  - 기준치 = 30. 시지도 亥子丑이면 기준치 = 45, 판정은 ≥ 0.9×45 (해석값). 일지 포함 火 3개 이상이면 충족.
  - 丙丁 일간 + 亥子丑월 + 신강(≥76), 壬癸 일간 + 巳午未월 + 신강이면 충족(각주 34).
  - 근거리 = 같은 기둥 또는 이웃한 기둥(해석값). 木·火 글자 위치로 판정.
  - 미충족이면 `yongsin` = 한습 `['火','木']` / 난조 `['水','金']`, `goodBranches` = 한습 `['未','戌']` / 난조 `['丑','辰']`.

- [ ] **Step 1: 실패하는 테스트**

```ts
test('예8 丑월 미충족 → 火木', () => expect(judgeJohu(P('丙申','辛丑','癸卯','己未'), q)).toMatchObject({ target:'hanseup', satisfied:false, yongsin:['火','木'] }));
test('예9 午월 미충족 → 水金, 丑辰 길', () => expect(judgeJohu(P('丙申','甲午','辛巳','壬辰'), q)).toMatchObject({ target:'nanjo', satisfied:false, yongsin:['水','金'], goodBranches:['丑','辰'] }));
test('예10 丑월 火44 → 충족', () => expect(judgeJohu(P('己巳','丁丑','戊子','丁巳'), q).satisfied).toBe(true));
test('예11 子월 미충족', () => expect(judgeJohu(P('丙申','庚子','庚寅','癸未'), q).satisfied).toBe(false));
test('예12 丑월 子시: 기준 45, 木火 36 → 미충족', () => expect(judgeJohu(P('乙未','己丑','甲午','甲子'), q).satisfied).toBe(false));
test('예5 申월 → 대상 아님', () => expect(judgeJohu(P('戊午','庚申','丁卯','甲辰'), q).target).toBeNull());
test('내격: 예3 癸가 亥에 통근', () => expect(checkNaegyeok(P('乙丑','己卯','癸亥','丙辰'), q).naegyeok).toBe(true));
test('내격: 예4 乙이 未 중기 乙에 통근', () => expect(checkNaegyeok(P('戊午','辛酉','乙未','壬午'), q).naegyeok).toBe(true));
```
(`P(...)`는 `fromStrings`, `q`는 각 사주의 `quantify` 결과를 쓰는 헬퍼.)

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(saju): naegyeok check and johu judgment`

### Task 5: 격국과 용희신 세트

**Files:** Create `src/saju/gyeokguk.ts`, `src/saju/yongsin.ts` / Test `tests/saju/gyeokguk.test.ts`, `tests/saju/yongsin.test.ts`

**Interfaces:**
- Consumes: Task 3·4 결과
- Produces:
  - `type Gyeok = '정재격'|'편재격'|'정관격'|'칠살격'|'정인격'|'편인격'|'식신격'|'상관격'|'건록격'|'양인격'|'비견격'|'겁재격'`, `judgeGyeok(p: Pillars): { gyeok: Gyeok; via: '투출'|'정기'; notes: Note[] }`, `gyeokYongsin(g: Gyeok, p: Pillars, q: Quant): { yong: Group[]; notes: Note[] }`
  - `toRoles(yong: Element[], hui: Element[], gil: Element[]): Record<Element, Role>` — 용신·희신·길신을 먼저 매기고, 기신 = 첫 용신을 극하는 오행(이미 매겨진 경우 건너뜀), 구신 = 기신을 생하는 오행, 나머지 한신.
  - `deriveYongsin(p: Pillars): { quant: Quant; johu: JohuResult; naegyeok: boolean; sets: YongsinSet[]; notes: Note[] }`
- 격 판정(`lee2019_yongsin_rules.md` 4절): 월지 지장간 중 월간·연간·시간에 투출한 것. 여러 개면 정기. 여기·중기만 투출해 둘 이상이면 정기 우선 + `Note{code:'GYEOK_SARYEONG_UNRESOLVED', interpretive:true}`. 투출 없으면 정기. 일간 戊己가 아니면 비견·겁재 대신 건록격·양인격. 격 이름은 일간과 그 천간의 십성.
- 격국용신: 정재·편재격 → 식상·관성 / 정관격 → 재성(support ≥61) 또는 인성(≤60 또는 상관 투출) / 정인격 → 관성·비겁 / 식신격 → 재성·관성 / 칠살격 → 식상(≥61) 또는 인성(≤60) / 상관격 → 인성·재성 / 편인격 → 재성 / 양인·건록·비견·겁재격 → 관성·식상. 합살·합상 규칙은 v1에서 제외하고 Note로 남긴다.
- `deriveYongsin` 순서: 조후 미충족이면 조후 세트 하나(`id:'johu'`). 아니면 억부:
  - 신약: 식상·재성·관성 중 최대가 식상 → 용 인성, 희 비겁 / 재성 → 용 비겁, 희 인성 / 관성 → 용 인성, 희 비겁 + `Note('식상제살 가능')`.
  - 신강: 일간 제외 비겁 ≥ 인성 → 용 관성, 희 재성, 길 식상 / 인성 > 비겁 → 용 재성, 희 식상.
  - 중화 구간: 억부 세트(위 규칙에서 신약·신강 쪽 사용)와 격국 세트(`id:'gyeok'`, 격국용신 묶음 둘 다 용신)를 모두 반환.
  - 통관: 일간 제외가 아닌 `byElement` 중 상극 관계인 두 오행이 각각 ≥40이고 차이 ≤10이면 통관 오행을 모든 세트에 길신으로 추가(해석값).
  - 조후가 충족됐고 조후 대상 월이면 Note `JOHU_SATISFIED`. 조후 용신과 억부 용신이 같으면 Note `JOHU_EOKBU_AGREE`.

- [ ] **Step 1: 실패하는 테스트**

```ts
const yong = (s: string[]) => deriveYongsin(fromStrings(s)).sets;
const useOf = (set: YongsinSet) => (Object.entries(set.roles) as [Element, Role][]).filter(([,r]) => r==='용신').map(([e])=>e).sort();
test('예3 신약 식상 과다 → 용 金, 희 水', () => { const [s] = yong(['乙丑','己卯','癸亥','丙辰']); expect(s.roles.金).toBe('용신'); expect(s.roles.水).toBe('희신'); });
test('예4 신약 관성 과다 → 용 水, 희 木', () => { const [s] = yong(['戊午','辛酉','乙未','壬午']); expect(s.roles.水).toBe('용신'); expect(s.roles.木).toBe('희신'); });
test('예5 중화신약: 억부 火/木 + 정재격 식상·관성(土·水)', () => {
  const sets = yong(['戊午','庚申','丁卯','甲辰']);
  expect(sets.map(s => s.id).sort()).toEqual(['eokbu','gyeok']);
  expect(judgeGyeok(fromStrings(['戊午','庚申','丁卯','甲辰'])).gyeok).toBe('정재격');
  expect(useOf(sets.find(s=>s.id==='gyeok')!)).toEqual(['土','水'].sort());
});
test('예6 중화신강: 억부 용 火 / 칠살격 → 식상 木', () => {
  const sets = yong(['丁酉','甲辰','壬申','己酉']);
  expect(sets.find(s=>s.id==='eokbu')!.roles.火).toBe('용신');
  expect(judgeGyeok(fromStrings(['丁酉','甲辰','壬申','己酉'])).gyeok).toBe('칠살격');
  expect(sets.find(s=>s.id==='gyeok')!.roles.木).toBe('용신');
});
test('예7 신강 비겁 과다 → 용 金, 희 土, 길 火', () => { const [s] = yong(['乙卯','己卯','甲子','己巳']); expect([s.roles.金, s.roles.土, s.roles.火]).toEqual(['용신','희신','길신']); });
test('예8 조후 우선 → 용 火, 희 木', () => { const s = yong(['丙申','辛丑','癸卯','己未']); expect(s).toHaveLength(1); expect(s[0].id).toBe('johu'); expect(s[0].roles.火).toBe('용신'); });
test('예10 조후 충족 → 억부 신강: 용 水', () => { const [s] = yong(['己巳','丁丑','戊子','丁巳']); expect(s.id).toBe('eokbu'); expect(s.roles.水).toBe('용신'); });
test('예2 통관 金이 길신', () => { const sets = yong(['戊戌','己未','壬子','庚子']); for (const s of sets) expect(['용신','희신','길신']).toContain(s.roles.金); });
```
격 판정 손계산: 예5는 월지 申(戊壬庚) 중 戊(연간)·庚(월간)이 투출 → 여러 개라 정기 庚 → 丁 일간의 정재 → 정재격. 예6은 월지 辰(乙癸戊) 중 투출 없음 → 정기 戊 → 壬 일간의 편관 → 칠살격, 일간 65(≥61)라 식상 木.

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(saju): gyeokguk and yongsin sets`

### Task 6: 합충 감지, 민감도, 종격 신호

**Files:** Create `src/saju/hapchung.ts`, `src/saju/jonggyeok.ts`; Modify `src/saju/yongsin.ts` (세트 추가) / Test `tests/saju/hapchung.test.ts`, `tests/saju/jonggyeok.test.ts`

**Interfaces:**
- Produces:
  - `detectHapChung(p: Pillars): { cheonganHap: [Stem,Stem,Element][]; samhap: { branches: Branch[]; el: Element }[]; banghap: { branches: Branch[]; el: Element }[]; yukhap: [Branch,Branch][]; chung: [Branch,Branch][] }` — 삼합 申子辰水·亥卯未木·寅午戌火·巳酉丑金, 방합 寅卯辰木·巳午未火·申酉戌金·亥子丑水. 세 지지가 모두 있을 때만 완성.
  - `sensitivity(p: Pillars): { changed: boolean; altQuant?: Quant }` — 완성된 삼합·방합의 지지 위치를 국 오행으로 `override`해 다시 계량. 단계가 바뀌면 `changed: true`.
  - `jonggyeokSignals(p: Pillars, q: Quant): { signals: ('a'|'b'|'c')[]; mainElement: Element | '식재관'; refSet?: YongsinSet }` — (a) 완성 삼합·방합 국 오행 ≠ 일간 오행 (b) 일간 외 7글자가 모두 식상·재성·관성이고 일간·인성 오행에 `hasRoot` 없음 (c) support ≤25 또는 ≥100 (해석값). 주된 오행 = 완성 국 오행, 없으면 일간 제외 `byElement` 최대. 참고 세트 = 주된 오행 용신, 그것을 생하는 오행·그것이 생하는 오행 희신. (b)면 식상·재성·관성 세 오행 용신.
  - `deriveYongsin`: `sensitivity.changed`면 변형 원국으로 구한 세트를 `id:'hapchung'`으로 추가. 종격 신호가 있으면 `refSet`을 `id:'jonggyeok'`으로 추가하고 Note `JONGGYEOK_SUSPECT`.
- [ ] **Step 1: 실패하는 테스트** — `data/lee2018_jonggyeok_cases.json` 9건: `expect_signal`이 true인 건 중 예7을 뺀 6건(예1·2·3·5·8·9)에서 `signals.length > 0`, 그리고 `refSet`의 용신·희신 오행 집합이 `c.yongsin`과 같다(순서 무관). 예7은 `test.todo`로 두고 "천간합 기반 미검출"을 주석에 적는다. 추가로 `detectHapChung(['戊午','壬午','己未','癸巳'])`(예9)의 `banghap[0].el === '火'`.
- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인** (기대와 다른 건은 테스트를 고치지 말고 보고)
- [ ] **Step 5: Commit** — `feat(saju): hapchung sensitivity and jonggyeok signals`

### Task 7: 한글 분해와 음오행 점수

**Files:** Create `src/name/hangul.ts`, `src/name/eumohaeng.ts` / Test `tests/name/eumohaeng.test.ts`

**Interfaces:**
- Produces: `decompose(syl: string): { cho: string; jung: string; jong: string }`, `interface EumOptions { iVowel: '土'|'none'; ieungFinal: '水'|'木' }` (기본 `{iVowel:'土', ieungFinal:'水'}`), `eumScore(fullName: string, opt?: EumOptions): Record<Element, number>`
- 자음: ㄱㅋ木 ㄴㄷㄹㅌ火 ㅁㅂㅍ土 ㅅㅈㅊ金 ㅇㅎ水. 쌍자음은 기본 자음과 같다(ㄲ→ㄱ). 겹받침은 대표음 자음 하나(ㄳ→ㄱ, ㄵ→ㄴ, ㄶ→ㄴ, ㄺ→ㄱ, ㄻ→ㅁ, ㄼ→ㄹ, ㅄ→ㅂ). 모음: ㅏㅐㅕㅖ木 ㅜㅛㅟ火 ㅡㅣㅢ土 ㅓㅔㅑㅒ金 ㅗㅠㅚ水. 나머지 겹모음 ㅘ(ㅗ+ㅏ)·ㅙ(ㅗ+ㅐ)·ㅝ(ㅜ+ㅓ)·ㅞ(ㅜ+ㅔ)는 반씩. 배점 초30·중40·종30, 받침 없으면 초성 60. `iVowel:'none'`이면 ㅣ의 40을 그 글자의 자음들에 똑같이 나눈다(ㅢ는 ㅡ 20 + ㅣ 20으로 보고 ㅣ 몫만 나눔).
- [ ] **Step 1: 실패하는 테스트**

```ts
const none = { iVowel: 'none', ieungFinal: '水' } as const;
test('반기문', () => expect(eumScore('반기문', none)).toEqual({ 木:140, 火:100, 土:60, 金:0, 水:0 }));
test('이병철', () => expect(eumScore('이병철', none)).toEqual({ 木:40, 火:30, 土:30, 金:70, 水:130 }));
test('이대호 (논문 표기 오류 정정)', () => expect(eumScore('이대호', none)).toEqual({ 木:40, 火:60, 土:0, 金:0, 水:200 }));
test('기본 설정 ㅣ=土: 이 → 水60 土40', () => expect(eumScore('이')).toEqual({ 木:0, 火:0, 土:40, 金:0, 水:60 }));
test('외자·복성 합계', () => { expect(sum(eumScore('김솔'))).toBe(200); expect(sum(eumScore('남궁민'))).toBe(300); }); // Review Focus 3
```

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(name): hangul decompose and eum-ohaeng score`

### Task 8: 자원오행

**Files:** Create `src/name/jawon.ts` / Test `tests/name/jawon.test.ts`

**Interfaces:**
- Consumes: `loadUnihan`, `loadRadicals`, `STEM_EL`, `BRANCH_EL`
- Produces: `interface Jawon { char: string; el: Element | null; weight: number; via: 'ganji'|'radical'|'conditional'|'unknown'; radical?: number; notes: Note[] }`, `jawonOf(ch: string): Jawon`
- 순서: (1) 천간·지지 글자 → 간지 오행, weight 1.0 (2) 부수 39(子)·161(辰) 글자 → 子부 火 0.4, 辰부 金 0.7 (via `conditional`) (3) 부수 → 214표, 강약 가중치는 Global Constraints. `ohaeng`이 둘 이상인 다른 부수는 첫 값 + 0.2 (4) unihan에 없거나 부수 오행이 없으면 `el:null, weight:0`. weight < 0.4면 Note `JAWON_WEAK`.
- [ ] **Step 1: 실패하는 테스트**

```ts
test.each([['甲','木',1.0,'ganji'],['未','土',1.0,'ganji'],['華','木',1.0,'radical'],['勳','土',0.2,'radical'],['孝','火',0.4,'conditional'],['農','金',0.7,'conditional'],['彬',null,0,'unknown'],['洪','水',1.0,'radical']])
  ('%s → %s', (ch, el, w, via) => expect(jawonOf(ch)).toMatchObject({ el, weight: w, via }));
test('勳은 약함 경고', () => expect(jawonOf('勳').notes.map(n=>n.code)).toContain('JAWON_WEAK'));
```
(彬: 부수 59 彡 = 불명 → `unknown`.)

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(name): jawon ohaeng`

### Task 9: 기준 A (원획, 4격, 81수리, 수리오행, 초성 배열)

**Files:** Create `src/name/strokes.ts` / Test `tests/name/strokes.test.ts`

**Interfaces:**
- Produces: `wonhoek(ch: string): number | null`, `interface Sagyeok { won: number; hyeong: number; i: number; jeong: number }`, `sagyeok(surname: string[], given: string[]): Sagyeok`, `isGilsu(n: number): boolean`, `suriElement(n: number): Element`, `choseongPattern(fullHangul: string): '길'|'흉'|'중립'`, `dolimFeasible(surname: string[], dolim: { pos: 'middle'|'last'; hanja: string }): boolean`, `criteriaA(...)` 결과 객체 `{ sagyeok, allGil: boolean, choseong: '길'|'흉'|'중립', good: boolean }`
- 원획 = 부수 원형 획수 + residual. 부수 원형 획수는 강희 부수 번호별 고정표(214개)를 `strokes.ts`에 상수로 둔다. 변형 부수가 들어간 글자도 부수 번호 기준이라 자동으로 원형 획수가 된다(氵=85 → 4). unihan에 없으면 `null`.
- 4격: 원격 = 이름 글자 합(외자면 이름 획 + 1), 형격 = 성 마지막 글자 + 이름 첫 글자, 이격 = 성 + 이름 마지막 글자(외자면 성 + 1), 정격 = 전체 합. 81 초과면 80을 뺀다. 복성은 성 획수를 합쳐 하나로 본다.
- 길수 35개와 수리오행은 설계 7.7. 초성 배열은 `data/lee2017a_rules.md` 1절(다수설 오행 ㄱㅋ木 ㄴㄷㄹㅌ火 ㅇㅎ土 ㅅㅈㅊ金 ㅁㅂㅍ水).
- `dolimFeasible`: 나머지 한 글자 원획 1~30을 모두 넣어 4격 전부 길수인 경우가 있으면 true.
- [ ] **Step 1: 실패하는 테스트**

```ts
test('원획', () => { expect(wonhoek('洪')).toBe(10); expect(wonhoek('金')).toBe(8); expect(wonhoek('李')).toBe(7); });
test('4격', () => expect(sagyeok(['金'], ['大','中'])).toEqual({ won: 7, hyeong: 11, i: 12, jeong: 15 })); // 金8 大3 中4
test('81 초과 감산', () => expect(reduce81(85)).toBe(5));
test('길수 목록', () => { expect(isGilsu(81)).toBe(true); expect(isGilsu(2)).toBe(false); expect(isGilsu(52)).toBe(true); });
test.each([
  ['민기태', '길'], // 水木火: 순방향 상생
  ['기민서', '길'], // 木水金: 역방향 상생
  ['수민지', '길'], // 金水金: 양끝이 가운데를 생함
  ['이목금', '흉'], // 土水木: 土剋水 인접 상극
  ['고경구', '중립'], // 木木木
])('초성 배열 %s → %s', (n, e) => expect(choseongPattern(n)).toBe(e));
test('외자 원격', () => expect(sagyeok(['金'], ['大']).won).toBe(4)); // 大 3 + 1
```
`reduce81(n: number): number`도 export한다.

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(name): criteria A strokes and patterns`

### Task 10: 발음 변환과 후보 검사

**Files:** Create `src/name/pronounce.ts`, `src/name/checks.ts` / Test `tests/name/pronounce.test.ts`, `tests/name/checks.test.ts`

**Interfaces:**
- Produces:
  - `pronounce(full: string): string` — 연음(받침 + ㅇ초성), 비음화(ㄱㄷㅂ + ㄴㅁ → ㅇㄴㅁ, ㄹ의 비음화), 유음화(ㄴ+ㄹ, ㄹ+ㄴ → ㄹㄹ), 격음화(ㅎ 앞뒤 ㄱㄷㅂㅈ), 경음화(ㄱㄷㅂ 뒤 ㄱㄷㅂㅅㅈ). ㄴ첨가는 v1에서 제외.
  - `interface AvoidName { hangul: string; hanja?: string; relation: 'elder'|'peer' }`, `interface CandidateInput { hangul: string; hanja: string }`, `interface CheckResult { eliminated: boolean; reasons: Note[]; warnings: Note[] }`, `checkCandidate(c: CandidateInput, ctx: { surname: {hangul:string; hanja:string}; dolim?: {pos:'middle'|'last'; hangul:string; hanja:string}; avoid: AvoidName[]; inmyeong: Map<string, InmyeongEntry> }): CheckResult`
- 탈락: 인명용 목록에 없음(`NOT_INMYEONG`), 음 불일치(`READING_MISMATCH`, 두음 허용: 리↔이, 라↔나, 녀↔여 등 ㄹ→ㄴ/ㅇ, ㄴ→ㅇ), 성 포함 5자 초과(`TOO_LONG`), 돌림자 불일치(`DOLIM_MISMATCH`), 또래 이름 한글 완전 일치(`PEER_SAME`, 돌림자 자리 제외하고 비교할 글자가 남아 있을 때).
- 경고: 웃어른과 한글 또는 한자 한 글자라도 겹침(`ELDER_OVERLAP`, source "장유승 2021 p.16·34"), 또래와 발음(`pronounce`) 자모 하나 차이(`PEER_SIMILAR`), 흉자 목록(`BAD_CHAR`: 死 病 亡 凶 殺 苦 哭 惡 鬼 喪, interpretive), 내부코드 글자(`COURT_NONSTANDARD`).
- [ ] **Step 1: 실패하는 테스트**

```ts
test('발음', () => { expect(pronounce('박나리')).toBe('방나리'); expect(pronounce('김은우')).toBe('기므누'); expect(pronounce('송학림')).toBe('송항님'); });
test('인명용 아님 탈락', () => expect(run({ hangul:'민준', hanja:'敏𠀀' }).reasons[0].code).toBe('NOT_INMYEONG'));
test('姬는 통과 + 내부코드 경고', () => { const r = run({ hangul:'희주', hanja:'姬珠' }); expect(r.eliminated).toBe(false); expect(r.warnings.map(w=>w.code)).toContain('COURT_NONSTANDARD'); }); // Review Focus 2
test('두음: 李 성 + 理 → 리/이 허용', () => expect(run({ hangul:'이안', hanja:'理安' }).eliminated).toBe(false));
test('또래 완전 일치 탈락', () => expect(run({ hangul:'서준', hanja:'瑞俊' }, { avoid:[{hangul:'서준', relation:'peer'}] }).reasons[0].code).toBe('PEER_SAME'));
test('연음 후 발음 유사 경고', () => expect(run({ hangul:'은우', hanja:'恩祐' }, { surname:{hangul:'김',hanja:'金'}, avoid:[{hangul:'은후', relation:'peer'}] }).warnings.map(w=>w.code)).toContain('PEER_SIMILAR')); // Review Focus 4
test('웃어른 글자 겹침 경고', () => expect(run({ hangul:'민수', hanja:'敏洙' }, { avoid:[{hangul:'영수', hanja:'永洙', relation:'elder'}] }).warnings.map(w=>w.code)).toContain('ELDER_OVERLAP'));
```
(`run`은 기본 ctx를 채우는 테스트 헬퍼. 기본 성 `{hangul:'김', hanja:'金'}`.)

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(name): pronunciation and candidate checks`

### Task 11: 기준 B 점수와 정렬

**Files:** Create `src/name/score.ts` / Test `tests/name/score.test.ts`

**Interfaces:**
- Consumes: `eumScore`, `jawonOf`, `YongsinSet`, `deriveYongsin` 결과의 `quant.support`·`johu`
- Produces: `ROLE_W: Record<Role, number>`, `interface BScore { setId: string; eum: number; ja: number; bae: number; total: number }`, `scoreB(fullHangul: string, surnameHanja: string[], givenHanja: string[], set: YongsinSet, ctx: { urgent: boolean; goodBranches: Branch[] }): BScore`, `rank(cands: { id: string; scores: BScore[] }[]): { id: string; key: number; mean: number; followsSet: string }[]`
- S_eum = Σ(음오행 점수 × ROLE_W) / Σ(음오행 점수) × 100. S_ja = 이름 글자(성 제외)의 (ROLE_W[role(el)] × weight) 평균 × 100, el이 null이면 0. `goodBranches`에 든 글자(조후 사주의 未戌·丑辰)는 그 글자 항목에 +0.4 (상한 1.0). S_bae = 성+이름 자원오행 이웃 쌍 평균(상생 +1, 동일 0, 상극 −1, null 포함 쌍 0) × 100. `urgent`(신약·신강 또는 조후 미충족)면 성-첫 글자 상극을 0. total = 0.4·eum + 0.4·ja + 0.2·bae, 소수 둘째 자리 반올림. `rank`는 key = 세트별 total 최솟값 내림차순, 동점이면 평균 내림차순, 그다음 id 오름차순. `followsSet` = total이 가장 높은 세트 id.
- [ ] **Step 1: 실패하는 테스트** — 손계산 3건을 테스트로 고정한다.
  - 세트 S1 = `toRoles(['木'], ['水'], ['火'])` = `{木:'용신',水:'희신',火:'길신',金:'기신',土:'구신'}`, 후보 `이수민 / 李洙旼`, ctx `{urgent:false, goodBranches:[]}`. 구현 전에 `eumScore('이수민')`, `jawonOf('洙')`, `jawonOf('旼')`로 입력값을 뽑아 손으로 eum·ja·bae·total을 계산하고, 그 숫자를 `toEqual({ eum, ja, bae, total })`에 그대로 넣는다. 계산 과정은 테스트 주석 세 줄로 남긴다.
  - 같은 후보를 S1과 S2(용 火, 희 土, 기 水) 두 세트로 채점해 `rank` 결과의 key가 두 total 중 작은 값인지 확인.
  - `urgent:true`면 성-첫 글자 상극 쌍의 bae 기여가 0이 되는지 확인(李 木, 첫 글자를 金 글자로 둔 후보).
- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(name): criteria B score and ranking`

### Task 12: LLM 경계 모듈

**Files:** Create `src/llm/boundary.ts` / Test `tests/llm/boundary.test.ts`

**Interfaces:**
- Produces: `buildPayload(result: PipelineResult): LlmPayload` — 포함: 용희신 세트(roles), 단계, 후보별 한글·한자·점수·경고 코드. 제외: 출생일시, 원국 간지, 부모·형제·피할 이름. `validateNarrative(text: string, result: PipelineResult): { ok: boolean; problems: string[] }` — 문장 속 숫자(정수·소수)가 결과의 점수 값 집합에 있는지, `(木|火|土|金|水)`와 `용신|희신|기신` 조합이 결과 roles와 맞는지, `길|흉` 표현이 기준 A 결과와 맞는지 검사.
- 이 PoC에서 LLM 호출 코드는 두지 않는다. 후보 제안과 서술은 이 세션의 Claude가 만들어 입력 파일(`candidates`, `narratives`)로 넣는다. `narratives`는 `{ candidateId: string; text: string }[]`.
- [ ] **Step 1: 실패하는 테스트**

```ts
test('페이로드에 개인정보 없음', () => { const s = JSON.stringify(buildPayload(sample)); for (const x of ['2024', '甲辰', '영수', '김철수']) expect(s).not.toContain(x); });
test('틀린 숫자 문장 거부', () => expect(validateNarrative('기준 B 총점 99.9점입니다.', sample).ok).toBe(false));
test('틀린 용신 문장 거부', () => expect(validateNarrative('이 사주의 용신은 金입니다.', sample).ok).toBe(false)); // sample 용신 木
test('맞는 문장 통과', () => expect(validateNarrative(`용신 木을 보완하는 이름입니다.`, sample).ok).toBe(true));
```
(`sample`은 `tests/fixtures/sample-result.json`. 이 Task에서 `PipelineResult` 타입을 `src/types.ts`에 정의하고(필드는 Task 13 Interfaces 참조), 출생 2024년, 일간 甲辰, 피할 이름 '영수', 부모 '김철수', 용신 木인 최소 객체를 손으로 만든다. Task 13에서 실제 출력으로 교체한다.)

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: Commit** — `feat(llm): payload builder and narrative validator`

### Task 13: 파이프라인, HTML 리포트, CLI

**Files:** Create `src/pipeline.ts`, `src/report/html.ts`, `src/cli.ts`, `tests/fixtures/input-sample.json` / Test `tests/pipeline.test.ts`

**Interfaces:**
- Produces: `interface NamingInput { birth: BirthInput; gender?: string; birthOrder?: string; surname: { hangul: string; hanja: string; bongwan?: string }; dolim?: { pos:'middle'|'last'; hangul: string; hanja: string }; parents?: string[]; siblings?: string[]; avoid: AvoidName[]; candidates: CandidateInput[]; narratives?: { candidateId: string; text: string }[]; options?: { eum?: EumOptions } }`, `type PipelineResult` (saju, yongsin, candidates[{id, input, check, jawon[], eum, criteriaA, scores: BScore[], rank?}], eliminated[], notes[]), `runPipeline(input: NamingInput): PipelineResult`, `renderHtml(r: PipelineResult): string`, CLI `npx tsx src/cli.ts <input.json> <out.html> [--json out.json]`
- 후보 id = `${hangul}/${hanja}`. 출력 JSON은 키를 재귀 정렬해 직렬화한다.
- 리포트 섹션은 설계 8장 순서. 해석값(`interpretive: true`)은 "해석값" 배지. `narratives`는 `validateNarrative` 통과분만 "LLM 서술" 배지와 함께 싣고, 실패분은 버리고 `Note NARRATIVE_REJECTED`를 남긴다. 끝에 출처·한계 섹션(학설 목록, 해석값 목록, 합충 미반영, 실증 근거 없음, 데이터 버전 `inmyeong 2026-11-26`, `radical 이재승 2024`).
- [ ] **Step 1: 실패하는 테스트**

```ts
test('결정론', () => { const a = run(sampleInput), b = run(sampleInput); expect(a).toBe(b); }); // run = JSON 직렬화
test('전원 탈락이어도 리포트 생성', () => { // Review Focus 5
  const r = runPipeline({ ...sampleInput, candidates: [{ hangul:'가나', hanja:'𠀀𠀀' }] });
  expect(r.candidates.filter(c => !c.check.eliminated)).toHaveLength(0);
  expect(renderHtml(r)).toContain('탈락');
});
test('리포트에 해석값 배지와 출처 섹션', () => { const h = renderHtml(runPipeline(sampleInput)); expect(h).toContain('해석값'); expect(h).toContain('이재승'); });
test('검증 실패 서술은 버림', () => { const r = runPipeline({ ...sampleInput, narratives: [{ candidateId: sampleId, text: '총점 123.45점' }] }); expect(r.notes.map(n=>n.code)).toContain('NARRATIVE_REJECTED'); });
```

- [ ] **Step 2–4: 실패 확인 → 구현 → 통과 확인**
- [ ] **Step 5: 전체 테스트** — `npx vitest run` → 전부 PASS (`it.fails`/`todo` 제외)
- [ ] **Step 6: CLI 실행 확인** — `npx tsx src/cli.ts tests/fixtures/input-sample.json out/sample.html --json out/sample.json` → 파일 두 개 생성, 같은 명령 재실행 후 `cmp out/sample.json` 동일
- [ ] **Step 7: `tests/fixtures/sample-result.json`을 실제 출력으로 교체하고 Task 12 테스트 재실행** → PASS
- [ ] **Step 8: Commit** — `feat: pipeline, html report, cli`
