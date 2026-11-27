/** 모델 이름으로 호출처를 고른다: qwen* → Model Studio(.dev.vars 또는 환경 변수의 DASHSCOPE_*), 그 밖 → claude CLI(구독) */
import { existsSync, readFileSync } from 'node:fs';
import { callClaude } from './claude-cli.js';
import { callQwen, parseDevVars } from './qwen.js';

function qwenEnv(): { apiKey: string; baseUrl: string } {
  const dev = existsSync('.dev.vars') ? parseDevVars(readFileSync('.dev.vars', 'utf8')) : {};
  const apiKey = process.env.DASHSCOPE_API_KEY ?? dev.DASHSCOPE_API_KEY, baseUrl = process.env.DASHSCOPE_BASE_URL ?? dev.DASHSCOPE_BASE_URL;
  if (!apiKey || !baseUrl) throw new Error('DASHSCOPE_API_KEY·DASHSCOPE_BASE_URL이 없음(.dev.vars 또는 환경 변수)');
  return { apiKey, baseUrl };
}

export async function callLLM(system: string, input: unknown, model: string): Promise<{ output: any; model: string[] }> {
  if (model.startsWith('qwen')) return callQwen({ ...qwenEnv(), model, system, input });
  return callClaude(system, input, model);
}
