import { expect, test } from 'vitest';
import { callOpenAICompatible, parseDevVars } from '../src/llm/openai-compatible.js';
import { llmConfig } from '../src/llm/provider.js';

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const f = async (url: any, init: any) => {
    const h = new Headers(init.headers);
    calls.push({ url: String(url), headers: Object.fromEntries(h.entries()), body: JSON.parse(init.body) });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return { f, calls };
}
const completion = (content: string) => ({ id: 'x', object: 'chat.completion', created: 0, model: 'qwen4-max', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] });

test('OpenAI SDK로 {baseUrl}/chat/completions를 부르고, 코드 블록 표시를 떼 JSON으로 읽는다', async () => {
  const { f, calls } = fakeFetch(200, completion('```json\n{"ratings":[{"name":"서린","score":80,"reason":"r"}]}\n```'));
  const r = await callOpenAICompatible({ apiKey: 'k', baseUrl: 'https://x/compatible-mode/v1', model: 'qwen4-max', system: 'S', input: { a: 1 }, fetch: f as any });
  expect(r.output.ratings[0].score).toBe(80);
  expect(r.model).toEqual(['qwen4-max']);
  expect(calls[0].url).toBe('https://x/compatible-mode/v1/chat/completions');
  expect(calls[0].headers.authorization).toBe('Bearer k');
  expect(calls[0].body.model).toBe('qwen4-max');
  expect(calls[0].body.messages).toEqual([{ role: 'system', content: 'S' }, { role: 'user', content: '{"a":1}' }]);
});
test('업체별 추가 옵션(예: enable_thinking)을 요청 본문에 그대로 넣는다', async () => {
  const { f, calls } = fakeFetch(200, completion('{"ok":true}'));
  await callOpenAICompatible({ apiKey: 'k', baseUrl: 'https://x', model: 'm', system: 's', input: {}, options: { enable_thinking: false }, fetch: f as any });
  expect(calls[0].body.enable_thinking).toBe(false);
});
test('HTTP 오류는 상태 코드를 담아 던지되 API 키는 메시지에 넣지 않는다', async () => {
  const { f } = fakeFetch(401, { error: { code: 'invalid_api_key', message: 'bad key' } });
  const err = await callOpenAICompatible({ apiKey: 'secret-key', baseUrl: 'https://x', model: 'm', system: 's', input: {}, fetch: f as any }).catch(e => e);
  expect(String(err.message)).toMatch(/401/);
  expect(String(err.message)).not.toContain('secret-key');
});
test('.dev.vars 형식(주석·빈 줄·따옴표)을 읽는다', () => {
  expect(parseDevVars('# c\nA=1\n\nB="two"\nC = x=y\n')).toEqual({ A: '1', B: 'two', C: 'x=y' });
});
test('설정: LLM_* 이름을 쓰고, 없으면 DASHSCOPE_* 이름도 읽는다. 호출처 기본값은 claude-cli', () => {
  expect(llmConfig({}, {}).provider).toBe('claude-cli');
  expect(llmConfig({ LLM_PROVIDER: 'openai-compatible' }, { DASHSCOPE_API_KEY: 'k', DASHSCOPE_BASE_URL: 'u' }))
    .toEqual({ provider: 'openai-compatible', apiKey: 'k', baseUrl: 'u', options: {} });
  expect(llmConfig({ LLM_PROVIDER: 'openai-compatible', LLM_API_KEY: 'a', LLM_BASE_URL: 'b', LLM_OPTIONS: '{"enable_thinking":false}' }, { DASHSCOPE_API_KEY: 'k' }))
    .toEqual({ provider: 'openai-compatible', apiKey: 'a', baseUrl: 'b', options: { enable_thinking: false } });
  expect(() => llmConfig({ LLM_PROVIDER: 'openai-compatible' }, {})).toThrow(/LLM_API_KEY/);
});

import { cacheSuffix } from '../src/llm/provider.js';
test('캐시 키 덧붙임: 추가 옵션이 있을 때만 붙여 기존 기록(claude-cli, 옵션 없음)은 그대로 쓴다', () => {
  expect(cacheSuffix({ provider: 'claude-cli' })).toBe('');
  expect(cacheSuffix({ provider: 'openai-compatible', apiKey: 'k', baseUrl: 'u', options: {} })).toBe('');
  expect(cacheSuffix({ provider: 'openai-compatible', apiKey: 'k', baseUrl: 'u', options: { enable_thinking: false } })).toBe('|{"enable_thinking":false}');
});

test('응답 본문이 JSON이 아니면 최대 formatRetries(기본 2)번 다시 요청한다', async () => {
  let n = 0;
  const f = async () => new Response(JSON.stringify(completion(n++ === 0 ? '{"ratings": [ {"name" "서린"}' : '{"ok":true}')), { status: 200, headers: { 'content-type': 'application/json' } });
  const r = await callOpenAICompatible({ apiKey: 'k', baseUrl: 'https://x', model: 'm', system: 's', input: {}, fetch: f as any });
  expect(r.output).toEqual({ ok: true });
  expect(n).toBe(2);
  n = 0;
  const bad = async () => { n++; return new Response(JSON.stringify(completion('not json')), { status: 200, headers: { 'content-type': 'application/json' } }); };
  await expect(callOpenAICompatible({ apiKey: 'k', baseUrl: 'https://x', model: 'm', system: 's', input: {}, fetch: bad as any })).rejects.toThrow(/JSON/);
  expect(n).toBe(3);
});

import { pickVar } from '../src/llm/provider.js';
test('설정 값은 환경 변수가 먼저, 없으면 .dev.vars', () => {
  expect(pickVar({ LLM_NAMER_MODEL: 'a' }, { LLM_NAMER_MODEL: 'b' }, 'LLM_NAMER_MODEL')).toBe('a');
  expect(pickVar({}, { LLM_PAIR_MODEL: 'b' }, 'LLM_PAIR_MODEL')).toBe('b');
  expect(pickVar({}, {}, 'LLM_PAIR_MODEL')).toBeUndefined();
});
