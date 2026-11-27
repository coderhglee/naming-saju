# 작명 리포트 Workers 이전 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 지금 로컬 CLI로 돌리는 작명 리포트를 naming-saju(Cloudflare Workers 템플릿, `/Users/huvitz/workspace/naming-saju`)에서 Workers 앱으로 바꿔, 웹 신청 폼 → Qwen 작명가 심사 → 이름풀이 웹페이지까지 한 흐름으로 만든다.

**Architecture:** 작명 엔진(사주·채점·리포트 HTML, 순수 TypeScript)은 그대로 옮기고 파일 읽기만 번들 JSON과 D1 조회로 바꾼다. LLM 호출(이름다움 심사 3회, 한자 짝 고르기 3회)은 몇 분 걸리므로 HTTP 요청 안에서 돌리지 않고 Cloudflare Workflow로 단계마다 나눠 실행한다. React 폼이 작업을 만들고 상태를 폴링하다가, 끝나면 Worker가 만든 리포트 HTML을 보여 준다.

**Tech Stack:** Hono 4.11, React 19, Vite 7 + @cloudflare/vite-plugin, Cloudflare Workflows, D1, Alibaba Model Studio(DashScope) OpenAI 호환 API, Vitest.

**Spec:** 별도 설계 문서 없음(이전 설계는 `docs/2026-11-26-naming-report-design.md`). 이 플랜의 근거는 작명 엔진(원본 브랜치 feat/naming-poc, 커밋 cb8d923까지)의 동작과 2026-11-27 대화에서 정한 기본값이다.

**저장소 상태(2026-11-27):** naming-saju는 create-cloudflare 템플릿(커밋 801dca2) 위에 작명 엔진 파일을 그대로 복사해 둔 상태다. 엔진 코드는 `src/{saju,name,report,data,llm}`, `src/pipeline.ts`, `src/types.ts`, `src/cli.ts`, 테스트는 `tests/`, 스크립트는 `scripts/`, 프롬프트는 `prompts/`, 개인 신청서·결과는 `private/`(커밋 제외)에 있다. 복사할 때 이름이 겹친 `package.json` 등은 템플릿 것이 남아 엔진 의존성이 빠져 있고, 원본 git 이력은 브랜치 `feat/naming-poc`(51개 커밋, 끝 cb8d923)와 `naming-poc-main`으로 가져와 두었다. 작업 폴더의 엔진 파일은 cb8d923과 같고, 다른 것은 템플릿과 이름이 겹친 `.gitignore`·`package.json`·`package-lock.json`·`tsconfig.json`과 사전 캐시 `data/dict_cache.json`(커밋 뒤 조회분 추가)뿐이다. 원본 설정은 `git show feat/naming-poc:package.json`처럼 꺼내 볼 수 있다.

## 범위 추정

| 구분 | 작업 | 크기 |
|---|---|---|
| 그대로 옮김 | 사주 계산, 후보 조합, 채점, 리포트 HTML, LLM 출력 검증(src/saju, src/name, src/report, src/llm/namer·hanja) 약 2,300줄 + 테스트 24개 파일 | 작음 (파일 읽기 3곳만 수정) |
| 바꿈 | 데이터 읽기(fs → 번들 JSON), 사전 조회(파일 → D1), LLM 호출(claude CLI → Qwen fetch), 한자 후보의 KS X 1001 판정(unzip → 미리 만든 JSON) | 중간 |
| 새로 만듦 | Workflow(긴 작업), 작업 상태·결과 저장(D1), API 3개, React 폼·진행 화면, 남용 방지, 배포 설정 | 중간~큼 |
| 검증 | Qwen으로 프롬프트 품질 재측정(지금 프롬프트는 Opus 기준으로 맞춤) | 중간, 결과에 따라 프롬프트 수정 |

전체 10개 작업, 숙련 개발자 기준 3~5일. 가장 큰 불확실성은 Qwen의 한국어 이름 판단 품질(Task 9)이고, 결과가 나쁘면 프롬프트 수정이 더 든다.

## 정해야 할 것 (기본값으로 진행하되 확인 필요)

1. **Cloudflare 요금제: 유료(Workers Paid) 전제.** 무료는 요청당 CPU 10 ms라 사주 계산·후보 255개 채점이 들어가지 않는다. 유료는 기본 30초, 최대 5분.
2. **Qwen 리전: 싱가포르(국제).** API 키는 리전에 묶인다. 베이징 리전은 데이터가 중국 본토로 간다.
3. **모델: `qwen4-max`로 시작**, Task 9 측정 뒤 `qwen3.7-plus`로 내릴지 정한다(비용·속도).
4. **남용 방지: Cloudflare Turnstile.** 공개 폼이 유료 LLM을 부르므로 필요하다. 대안은 접속 코드.
5. **개인정보 보관: 신청서와 결과는 7일 뒤 삭제.** 출생일시·부모 이름이 서버에 남는다. Qwen에는 지금처럼 성·성별·출생 연도·이름 후보·원하는 뜻만 보낸다.

## Global Constraints

- LLM 페이로드에는 생년월일시·부모/가족 이름·피할 이름을 넣지 않는다(원본 `src/llm/boundary.ts` 원칙). 넣는 것은 성(한글)·성별·출생 연도·이름 후보·한자 목록·원하는 뜻(wish)뿐이다.
- LLM 출력은 원본의 검증 함수(`validate*`, `dropInvalidPairs`, `mergeRuns`, `mergePairRuns`, `filterByWish`)를 그대로 거친다. 검증을 빼거나 느슨하게 하지 않는다.
- 기본값(원본 make-report와 같게): 이름다움 3회 평균, `weight 0.6`, `minScore 65`, `softMin 72`, `softPenalty 1`, 한자 짝 3회 합침·최대 5개, `wishPenalty 8`.
- Qwen API 키는 Worker secret `DASHSCOPE_API_KEY`로만 둔다. 저장소·번들·응답에 넣지 않는다.
- 데이터 출처 표시 유지: 대법원 통계·인명용 한자, 국립국어원 우리말샘(CC BY-SA 2.0 KR), 자막 빈도(CC BY-SA 4.0).
- Worker 번들 64 MiB(압축 전), 메모리 128 MB, Workflow 단계 결과 1 MiB 이하.

## Review Focus

- Qwen이 JSON 대신 코드 블록·설명을 섞거나 이름을 빠뜨림 → 지금처럼 코드 블록 제거, 빠진 이름만 재질의, 잘못된 짝만 버림. Task 4 테스트로 고정.
- Qwen 호출 실패(429·5xx·타임아웃) → Workflow 단계 재시도(최대 3회, 지수 대기), 끝내 실패하면 작업 상태 `failed`와 사용자에게 보이는 문구. Task 6 테스트.
- 같은 신청서를 두 번 제출 → 서로 다른 작업 id, 서로 섞이지 않음. Task 7 테스트.
- 폼 입력 오류(음력 윤달, 23시대 자시, 200자 넘는 원하는 뜻, '한글(한자)' 형식이 아닌 부모 이름) → 원본 `validateInput` 오류 문구를 400으로 돌려줌. Task 7 테스트.
- 사전에 없는 성(희귀 성) → D1에 없는 단어는 "단어 아님"으로 처리(원본 로컬 색인과 같음). Task 3 테스트.

---

### Task 1: 작명 엔진을 `src/naming`으로 정리하고 의존성 복구

**Files:**
- Move: `src/{saju,name,report,data,llm}`, `src/pipeline.ts`, `src/types.ts`, `src/cli.ts` → `src/naming/` 아래 같은 이름
- Move: `tests/*.test.ts`, `tests/fixtures/` → `tests/naming/`
- Modify: `package.json` (dependencies `manseryeok@2.0.0`, `@fullstackfamily/manseryeok@1.3.0`; devDependencies `vitest@5.1.2`, `tsx@4.23.15`; scripts `"test": "vitest run"`), `vitest.config.ts`(include `tests/**/*.test.ts` 유지), `tsconfig.worker.json`(include에 `src/naming` 추가)

- [ ] **Step 1:** 엔진 파일을 `git mv` 대신 일반 이동으로 `src/naming/`, `tests/naming/`에 옮기고(아직 커밋 전이라 추적 파일 아님) import 경로와 `scripts/`의 import를 맞춘다. 템플릿의 `src/react-app`, `src/worker`는 그대로 둔다.
- [ ] **Step 2:** `npm install` 후 `npx vitest run tests/naming` — Expected: 원본과 같은 수(262 passed, 1 todo). 아직 Node 환경 테스트다.
- [ ] **Step 3:** `git status`로 `private/`, `data/raw/`, `data/opendict_everyday.json`이 목록에 없는지 확인(이미 `.gitignore`에 추가됨) 후 커밋 `chore: 작명 엔진을 src/naming으로 정리`

### Task 2: 데이터 읽기를 번들 JSON으로

**Files:**
- Create: `scripts/build-naming-data.ts` (CSV → JSON, Unihan의 KS X 1001 한자 집합 → `data/ksx1001.json`)
- Modify: `src/naming/data/load.ts`, `src/naming/data/name-ranks.ts`, `src/naming/data/syllable-combos.ts`, `src/naming/data/hanja-offer.ts`
- Test: `tests/naming/data-bundle.test.ts`

**Interfaces:**
- Produces: `loadInmyeong(): Map<string, InmyeongEntry>` 등 기존 함수 시그니처 유지. 내부에서 `import data from '../../../data/<name>.json'`만 쓴다. `ksxSet(): Set<string>`은 `data/ksx1001.json`(한자 배열)을 읽는다.

- [ ] **Step 1: 실패 테스트** — `src/naming` 아래 어떤 파일도 `node:fs`, `node:child_process`, `node:path`를 import하지 않는다(파일을 읽어 정규식으로 검사). 그리고 `offerHanja('서', sets, Infinity).length`가 원본 값(Task 1에서 기록)과 같다.
- [ ] **Step 2:** `npx vitest run tests/naming/data-bundle.test.ts` — Expected: FAIL(fs import 발견).
- [ ] **Step 3:** 빌드 스크립트로 JSON을 만들고 로더를 정적 import로 바꾼다. CSV 파서는 빌드 스크립트로 옮긴다.
- [ ] **Step 4:** 전체 `npx vitest run` — Expected: 모두 통과. `npm run build` 뒤 `dist/` Worker 번들 크기를 기록(64 MiB 한참 아래여야 함, 예상 3~4 MB).
- [ ] **Step 5:** 커밋

### Task 3: 사전 조회를 D1로

**Files:**
- Create: `migrations/0001_dict.sql` (`CREATE TABLE dict_words(word TEXT PRIMARY KEY, senses TEXT NOT NULL, subtitle_freq INTEGER)`)
- Create: `scripts/load-dict-d1.ts` (`data/opendict_everyday.json`(커밋 제외, `scripts/build-opendict-index.py`로 다시 만들 수 있음) + `ko_50k.txt` → INSERT 배치 SQL 파일, 100 KB 이하 문장으로 쪼갬)
- Create: `src/worker/dict.ts`
- Modify: `src/naming/name/dict.ts`, `src/naming/types.ts`, `wrangler.json`(d1_databases 바인딩 `DB`)
- Test: `tests/naming/dict-injected.test.ts`, `tests/worker/dict.test.ts`

**Interfaces:**
- Produces: `NamingInput.dictEntries?: Record<string, { senses: Sense[]; subtitleFreq: number | null }>` — 있으면 `dictInfo`가 파일 대신 이것을 쓴다(파이프라인은 동기 그대로).
- Produces: `lookupWords(db: D1Database, words: string[]): Promise<Record<string, { senses: Sense[]; subtitleFreq: number | null }>>` — 없는 단어는 `{ senses: [], subtitleFreq: null }`.

- [ ] **Step 1: 실패 테스트** — `dictEntries`에 `{ 소서: …小暑… }`를 넣으면 `wordCheck('소서','이소서')`가 DICT_WORD 경고를 낸다. `dictEntries`에 없는 단어는 경고 없음(DICT_UNCHECKED 아님).
- [ ] **Step 2:** 실행 — Expected: FAIL.
- [ ] **Step 3:** 구현. `lookupWords`는 `db.batch`로 100개씩 `SELECT … WHERE word IN (?,…)`(바인드 100개 제한).
- [ ] **Step 4:** `npx wrangler d1 migrations apply DB --local` 후 로컬 D1로 `lookupWords(['이유서','서린'])` 테스트 — Expected: 이유서 1건 이상, 서린 빈 목록.
- [ ] **Step 5:** 커밋

### Task 4: Qwen 호출과 LLM 단계 함수

**Files:**
- Create: `src/naming/llm/qwen.ts`, `src/naming/llm/steps.ts`
- Create: `src/naming/prompts/` (원본 `prompts/namer/naturalness-v3.md`, `hanja-pairs.md`를 `?raw`로 import)
- Test: `tests/naming/qwen.test.ts`, `tests/naming/steps.test.ts`

**Interfaces:**
- Produces: `callQwen(opts: { apiKey: string; baseUrl: string; model: string; system: string; input: unknown; fetch?: typeof fetch }): Promise<any>` — POST `{baseUrl}/chat/completions`, `Authorization: Bearer`, `temperature` 미지정, 응답 `choices[0].message.content`에서 코드 블록 표시를 떼고 JSON 파싱. 파싱 실패는 `QwenFormatError`.
- Produces: `rateNames(call, names, surname, sex, birthYear, tag): Promise<Record<string, NamerGrade>>` (원본 llm-naturalness의 검증·빠진 이름 재질의 2회 포함), `pickPairs(call, input, names, offered, tag): Promise<HanjaPairsOutput>` (원본 llm-hanja-pairs의 검증·`dropInvalidPairs`·재질의 포함). `call`은 `(system, input) => Promise<any>`.

- [ ] **Step 1: 실패 테스트** — 가짜 fetch로: (a) 응답이 ```` ```json … ``` ````이어도 파싱, (b) 이름 하나 빠진 첫 응답 + 빠진 이름만 준 두 번째 응답 → 합쳐 전체 반환, 두 번째 요청 `names`가 빠진 이름만, (c) 목록 밖 한자 짝은 버리고 나머지 반환.
- [ ] **Step 2:** 실행 — Expected: FAIL.
- [ ] **Step 3:** 원본 스크립트의 로직을 함수로 옮긴다. 파일 캐시는 쓰지 않는다(시크릿 모드가 기본).
- [ ] **Step 4:** 실행 — Expected: PASS.
- [ ] **Step 5:** 커밋

### Task 5: 리포트 생성 단계 함수(LLM 없이 조립)

**Files:**
- Create: `src/naming/report-flow.ts`
- Test: `tests/naming/report-flow.test.ts`

**Interfaces:**
- Produces: `prepare(input: NamingInput): { names: string[]; sources: Record<string,string> }` (원본 make-report ①), `keepNames(names, grades, opt): string[]`, `offeredFor(input, names): Record<string, {hanja: string; meaning: string}[]>`, `finish(input, grades, pairs, dict): { html: string; result: PipelineResult }` (④⑥: `runPipeline` + `renderSimple`).

- [ ] **Step 1: 실패 테스트** — `private/run-0404-inc1`(커밋 제외)의 `namer.json`·`hanja-pairs.json`을 픽스처로(이름·출생정보는 가상 값으로 바꾼 신청서와 함께) 넣으면 `finish` 결과 상위 3개 이름이 원본 결과와 같다.
- [ ] **Step 2–4:** 실패 확인 → 구현(원본 make-report 순서 그대로) → 통과.
- [ ] **Step 5:** 커밋

### Task 6: Workflow

**Files:**
- Create: `src/worker/naming-workflow.ts`
- Modify: `src/worker/index.ts`(Workflow 클래스 export), `wrangler.json`(`workflows` 바인딩 `NAMING`, `limits.cpu_ms: 60000`)
- Test: `tests/worker/workflow.test.ts`(`@cloudflare/vitest-pool-workers`, Qwen은 가짜 fetch)

**Interfaces:**
- Consumes: Task 4·5 함수, Task 3 `lookupWords`.
- Produces: `NamingWorkflow.run(event: { payload: { jobId: string } })` 단계: `load-input` → `rate-1..3`(각각 `rateNames`, 태그 r1~r3) → `dict` → `pairs-<batch>-1..3` → `finish` → `save`. 각 LLM 단계는 `retries: { limit: 3, delay: '10 seconds', backoff: 'exponential' }`. 단계 결과는 1 MiB 이하(이름 255개 점수 JSON 약 30 KB).

- [ ] **Step 1: 실패 테스트** — 가짜 Qwen으로 Workflow 1회 실행 → `jobs` 행이 `done`, `result_html`에 "이름 풀이". 첫 LLM 호출이 500을 두 번 낸 뒤 성공해도 `done`. 계속 500이면 `failed`와 `error`에 "작명가 응답을 받지 못했습니다".
- [ ] **Step 2–4:** 실패 확인 → 구현 → 통과.
- [ ] **Step 5:** 커밋

### Task 7: API

**Files:**
- Create: `migrations/0002_jobs.sql` (`jobs(id TEXT PRIMARY KEY, status TEXT, input TEXT, result_html TEXT, error TEXT, created_at INTEGER)`)
- Modify: `src/worker/index.ts`
- Test: `tests/worker/api.test.ts`

**Interfaces:**
- Produces: `POST /api/jobs` (JSON 신청서 + `turnstileToken`) → 201 `{ id }` / 400 `{ error }`; `GET /api/jobs/:id` → `{ status: 'queued'|'running'|'done'|'failed', step?: string, error?: string }`; `GET /report/:id` → `text/html` 리포트(완료 전 404). id는 `crypto.randomUUID()`.

- [ ] **Step 1: 실패 테스트** — 정상 신청서 → 201, 같은 신청서 두 번 → 다른 id. `wish` 201자 → 400, 메시지에 "원하는 이름 뜻". 부모 이름 '홍길동(洪' → 400. Turnstile 검증 실패 → 403.
- [ ] **Step 2–4:** 실패 확인 → 구현(`validateInput` 재사용, Turnstile은 `TURNSTILE_SECRET` secret으로 siteverify) → 통과.
- [ ] **Step 5:** 커밋

### Task 8: React 폼과 진행 화면

**Files:**
- Modify: `src/react-app/App.tsx`, `src/react-app/App.css`
- Create: `src/react-app/NamingForm.tsx`, `src/react-app/JobStatus.tsx`

**Interfaces:**
- Consumes: Task 7 API.
- 폼 항목(원본 신청서와 같음): 양력/음력, 생년월일, 시·분, 출생 지역(시도), 성별, 서열, 성 한글/한자, 본관(표시만), 돌림자 사용·위치·한글/한자, 부모 성명 '한글(한자)', 형제자매, 피할 이름(웃어른/또래), 생각해 둔 이름, 원하는 이름 뜻·스타일(200자). 제출 뒤 `JobStatus`가 3초마다 폴링하고 현재 단계를 "이름다움 심사 2/3"처럼 보여 주며, 완료되면 `/report/:id`로 이동.

- [ ] **Step 1:** `npm run dev`로 폼을 채워 제출 → 진행 화면 → 리포트까지 수동 확인(가짜 Qwen 모드 `QWEN_FAKE=1`). 휴대폰 너비 375px에서 가로 스크롤 없음.
- [ ] **Step 2:** 커밋

### Task 9: Qwen 품질 재측정

**Files:**
- Create: `scripts/eval-qwen.ts`

- [ ] **Step 1:** `private/eval/gold-sample.json`(이름 32개)과 그 Opus 결과로, Qwen 모델 2개(`qwen4-max`, `qwen3.7-plus`)의 이름다움 점수를 3회씩 받는다. 측정: Opus와의 상관(원본 v3 Opus 반복 상관 0.904가 기준), 반복 일치, 72점 기준 판정 일치, 원본에서 걸러지던 '세서·세유' 같은 이름을 거르는지.
- [ ] **Step 2:** 실제 신청서 1건을 Qwen으로 끝까지 돌려 상위 10을 Opus 결과(`run-0404-inc1`)와 비교하고, 원본 `prompts/eval/judge-hanja.md` 블라인드 심사로 한자 뜻 품질을 잰다.
- [ ] **Step 3:** 결과를 `docs/qwen-eval.md`에 적고 모델·프롬프트를 정한다. 상관 0.8 미만이면 프롬프트를 Qwen용으로 고친 뒤 다시 잰다.
- [ ] **Step 4:** 커밋

### Task 10: 배포와 보관 정리

**Files:**
- Modify: `wrangler.json`(`triggers.crons: ["0 3 * * *"]`), `src/worker/index.ts`(`scheduled`: 7일 지난 `jobs` 행 삭제)
- Modify: `README.md`(배포 순서: D1 생성, 마이그레이션, 사전 적재, secret 3개 `DASHSCOPE_API_KEY`·`DASHSCOPE_BASE_URL`·`TURNSTILE_SECRET`, `npm run deploy`)

- [ ] **Step 1: 실패 테스트** — `scheduled` 실행 시 8일 전 행은 지워지고 6일 전 행은 남는다.
- [ ] **Step 2–4:** 실패 확인 → 구현 → 통과.
- [ ] **Step 5:** `npm run check`(빌드 + `wrangler deploy --dry-run`) 통과 확인 후 실제 배포는 사용자 승인 뒤.
- [ ] **Step 6:** 커밋
