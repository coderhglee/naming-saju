/** 작명가 LLM 호출: `claude -p` 헤드리스(로그인한 구독 사용, API 키 불필요). 나중에 SDK 호출로 바꿀 자리. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

export function callClaude(systemPrompt: string, input: unknown, model: string): { output: any; model: string[] } {
  const raw = execFileSync('claude', ['-p', JSON.stringify(input), '--system-prompt', systemPrompt, '--model', model, '--output-format', 'json', '--max-turns', '1'],
    { env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 << 20, timeout: 900_000 }).toString('utf8');
  const res = JSON.parse(raw);
  const text = String(res.result).replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { output: JSON.parse(text), model: Object.keys(res.modelUsage ?? {}) };
}

/** 실행 기록을 처음 한 번만 쓴다. 다른 프로세스가 먼저 썼으면 그 기록을 읽어 쓴다(동시 실행 때 결과를 하나로 맞춤). */
export function firstWrite<T>(path: string, run: T): T {
  try { writeFileSync(path, JSON.stringify(run, null, 1), { flag: 'wx' }); return run; }
  catch (e: any) { if (e?.code !== 'EEXIST') throw e; return JSON.parse(readFileSync(path, 'utf8')) as T; }
}
