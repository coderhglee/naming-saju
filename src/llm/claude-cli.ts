/** 작명가 LLM 호출: `claude -p` 헤드리스(로그인한 구독 사용, API 키 불필요). 나중에 SDK 호출로 바꿀 자리. */
import { execFileSync } from 'node:child_process';

export function callClaude(systemPrompt: string, input: unknown, model: string): { output: any; model: string[] } {
  const raw = execFileSync('claude', ['-p', JSON.stringify(input), '--system-prompt', systemPrompt, '--model', model, '--output-format', 'json', '--max-turns', '1'],
    { env: { ...process.env, ANTHROPIC_API_KEY: '' }, maxBuffer: 64 << 20, timeout: 900_000 }).toString('utf8');
  const res = JSON.parse(raw);
  const text = String(res.result).replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { output: JSON.parse(text), model: Object.keys(res.modelUsage ?? {}) };
}
