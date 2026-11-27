export type Element = '木' | '火' | '土' | '金' | '水';
export type Stem = '甲' | '乙' | '丙' | '丁' | '戊' | '己' | '庚' | '辛' | '壬' | '癸';
export type Branch = '子' | '丑' | '寅' | '卯' | '辰' | '巳' | '午' | '未' | '申' | '酉' | '戌' | '亥';
export interface Pillar { stem: Stem; branch: Branch }
export interface Pillars { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }
export type Group = '비겁' | '인성' | '식상' | '재성' | '관성';
export type Role = '용신' | '희신' | '길신' | '한신' | '구신' | '기신';
export interface Note { code: string; message: string; source?: string; interpretive?: boolean }
export interface YongsinSet { id: string; label: string; roles: Record<Element, Role>; basis: Note[] }
export interface InmyeongEntry { hanja: string; readings: string[]; status: 'ok' | 'court_db_nonstandard_code'; meaning: string }
export interface RadicalEntry { no: number; ohaeng: Element[]; strength: string; status: string }
export interface UnihanEntry { radical: number; residual: number; total: number }
export const ELEMENTS: Element[] = ['木', '火', '土', '金', '水'];

// ── 파이프라인 결과 (Task 12에서 정의, Task 13이 채움) ──
import type { BirthInput } from './saju/pillars.js';
import type { AvoidName, CandidateInput, CheckResult, Dolim } from './name/checks.js';
import type { EumOptions } from './name/eumohaeng.js';
import type { Jawon } from './name/jawon.js';
import type { CriteriaA } from './name/strokes.js';
import type { BScore } from './name/score.js';
import type { Quant } from './saju/quantify.js';
import type { JohuResult } from './saju/johu.js';
import type { HapChung } from './saju/hapchung.js';
import type { Popularity } from './data/name-ranks.js';

export interface NamingInput {
  birth: BirthInput; region?: string; gender?: string; birthOrder?: string;
  surname: { hangul: string; hanja: string; bongwan?: string };
  dolim?: Dolim; parents?: string[]; elders?: string[]; siblings?: string[];
  avoid: AvoidName[]; candidates: CandidateInput[];
  /** 원하는 이름 뜻·스타일(자유 기술, 200자 이내). 작명가 한자 짝 고르기(prompts/namer/hanja-pairs.md)에 넘긴다 */
  wish?: string;
  narratives?: { candidateId: string; text: string }[];
  meaningNotes?: { candidateId: string; text: string }[];
  /** 작명가 LLM 이름다움 등급(scripts/llm-naturalness.ts 결과). 키는 성을 뺀 한글 이름 */
  namerGrades?: Record<string, NamerGrade>;
  options?: { eum?: EumOptions; /** 원하는 뜻 맞음 4점 미만일 때 1점당 감점(기본 8, 0이면 끔) */ wishPenalty?: number; excludePopular?: { recentYears: number; maxRank: number }; excludeSimilar?: boolean; excludeNames?: string[]; excludeWords?: boolean;
    /** filter: '하' 제외 / bonus: '하' 제외 + 등급별 가산점 / blend: minScore 미만 제외 + 순위 점수 = (1-weight)·사주 점수 + weight·작명가 점수 */
    namer?: { mode: 'filter' | 'bonus'; bonus?: { 상: number; 중: number } } | { mode: 'blend'; weight: number; minScore: number; /** 이 점수 미만은 제외하지 않고 1점당 softPenalty 감점 */ softMin?: number; softPenalty?: number } };
}
export interface NamerGrade { grade: '상' | '중' | '하'; score?: number; reason: string; model?: string; runs?: number }
export interface CandidateResult {
  id: string; input: CandidateInput; check: CheckResult; pronunciation: string;
  jawon: Jawon[]; eum: Record<Element, number>; criteriaA: CriteriaA | null; scores: BScore[];
  rank?: { position: number; key: number; mean: number; followsSet: string; bonus?: number; /** 원하는 뜻 맞음 감점 */ wishAdjust?: number; /** 작명가 점수 기준선 근처 감점 */ namerAdjust?: number }; narrative?: string;
  namer?: NamerGrade;
  meanings: { char: string; meaning: string }[]; meaningNote?: string;
  popularity?: Popularity;
}
export interface PipelineResult {
  input: NamingInput;
  saju: { pillars: string[]; correctedTime: { hour: number; minute: number }; quant: Quant; johu: JohuResult; naegyeok: boolean; hapchung: HapChung; notes: Note[] };
  sets: YongsinSet[];
  candidates: CandidateResult[];
  notes: Note[];
}
