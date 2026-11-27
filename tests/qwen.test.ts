import { expect, test } from 'vitest';
import { callQwen, parseDevVars } from '../src/llm/qwen.js';

const ok = (content: string) => async (url: string, init: any) => {
  (ok as any).last = { url, init };
  return new Response(JSON.stringify({ model: 'qwen4-max', choices: [{ message: { content } }] }), { status: 200 });
};

test('OpenAI 호환 /chat/completions로 보내고 코드 블록 표시를 떼서 JSON으로 읽는다', async () => {
  const f = ok('```json\n{"ratings":[{"name":"서린","score":80,"reason":"r"}]}\n```');
  const r = await callQwen({ apiKey: 'k', baseUrl: 'https://x/compatible-mode/v1/', model: 'qwen4-max', system: 'S', input: { a: 1 }, fetch: f as any });
  expect(r.output.ratings[0].score).toBe(80);
  expect(r.model).toEqual(['qwen4-max']);
  const { url, init } = (ok as any).last;
  expect(url).toBe('https://x/compatible-mode/v1/chat/completions');
  expect(init.headers.Authorization).toBe('Bearer k');
  const body = JSON.parse(init.body);
  expect(body.model).toBe('qwen4-max');
  expect(body.messages).toEqual([{ role: 'system', content: 'S' }, { role: 'user', content: '{"a":1}' }]);
});
test('HTTP 오류는 상태 코드와 함께 던지되 API 키는 메시지에 넣지 않는다', async () => {
  const f = async () => new Response('{"error":{"code":"invalid_api_key"}}', { status: 401 });
  await expect(callQwen({ apiKey: 'secret-key', baseUrl: 'https://x', model: 'm', system: 's', input: {}, fetch: f as any }))
    .rejects.toThrow(/401/);
  await callQwen({ apiKey: 'secret-key', baseUrl: 'https://x', model: 'm', system: 's', input: {}, fetch: f as any }).catch(e => expect(String(e.message)).not.toContain('secret-key'));
});
test('.dev.vars 형식(주석·빈 줄·따옴표)을 읽는다', () => {
  expect(parseDevVars('# c\nA=1\n\nB="two"\nC = x=y\n')).toEqual({ A: '1', B: 'two', C: 'x=y' });
});
