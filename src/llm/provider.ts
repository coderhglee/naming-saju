/*
 * 작명가 LLM 호출처는 모델 이름이 아니라 설정으로 고른다.
 * - LLM_PROVIDER=openai-compatible: OpenAI 호환 API(LLM_BASE_URL·LLM_API_KEY, 추가 옵션 LLM_OPTIONS JSON). DASHSCOPE_* 이름도 읽는다.
 * - LLM_PROVIDER=claude-cli(기본): 로컬 개발용 claude CLI(구독)
 * - 단계별 모델: LLM_NAMER_MODEL(이름다움 심사), LLM_PAIR_MODEL(한자 짝 고르기). make-report의 --model·--pair-model 기본값이 된다.
 * 값은 환경 변수가 먼저, 없으면 .dev.vars.
 */
import { existsSync, readFileSync } from 'node:fs';
import { callClaude } from './claude-cli.js';
import { callOpenAICompatible, parseDevVars } from './openai-compatible.js';

type Vars = Record<string, string | undefined>;
export type LlmConfig = { provider: 'claude-cli' } | { provider: 'openai-compatible'; apiKey: string; baseUrl: string; options: Record<string, unknown> };

/** 설정 값 하나: 환경 변수가 먼저, 없으면 .dev.vars */
export const pickVar = (env: Vars, dev: Vars, k: string) => env[k] ?? dev[k];
const devVars = () => (existsSync('.dev.vars') ? parseDevVars(readFileSync('.dev.vars', 'utf8')) : {});
/** 현재 실행의 설정 값(예: LLM_NAMER_MODEL, LLM_PAIR_MODEL) */
export const llmVar = (k: string) => pickVar(process.env, devVars(), k);

export function llmConfig(env: Vars, dev: Vars): LlmConfig {
  const v = (k: string) => pickVar(env, dev, k);
  const provider = v('LLM_PROVIDER') ?? 'claude-cli';
  if (provider === 'claude-cli') return { provider };
  if (provider !== 'openai-compatible') throw new Error(`알 수 없는 LLM_PROVIDER: ${provider}`);
  const apiKey = v('LLM_API_KEY') ?? v('DASHSCOPE_API_KEY'), baseUrl = v('LLM_BASE_URL') ?? v('DASHSCOPE_BASE_URL');
  if (!apiKey || !baseUrl) throw new Error('LLM_API_KEY·LLM_BASE_URL이 없음(환경 변수 또는 .dev.vars)');
  return { provider, apiKey, baseUrl, options: v('LLM_OPTIONS') ? JSON.parse(v('LLM_OPTIONS')!) : {} };
}

/** 실행 기록 캐시 키에 덧붙일 값: 업체별 추가 옵션이 있을 때만(옵션이 결과를 바꾸므로) */
export function cacheSuffix(cfg: LlmConfig): string {
  return cfg.provider === 'openai-compatible' && Object.keys(cfg.options).length ? '|' + JSON.stringify(cfg.options) : '';
}
const currentConfig = () => llmConfig(process.env, devVars());
export const llmCacheSuffix = () => cacheSuffix(currentConfig());

export async function callLLM(system: string, input: unknown, model: string): Promise<{ output: any; model: string[] }> {
  const cfg = currentConfig();
  if (cfg.provider === 'claude-cli') return callClaude(system, input, model);
  return callOpenAICompatible({ apiKey: cfg.apiKey, baseUrl: cfg.baseUrl, options: cfg.options, model, system, input });
}
