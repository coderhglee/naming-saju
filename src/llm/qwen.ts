/*
 * 작명가 LLM 호출: Alibaba Model Studio(DashScope) OpenAI 호환 API.
 * POST {baseUrl}/chat/completions, Authorization: Bearer <키>. 키는 리전에 묶인다(싱가포르 키는 싱가포르 주소에서만).
 * 응답 본문은 JSON 계약(prompts/namer/*.md)을 따르며, 코드 블록 표시가 붙어 오면 뗀다.
 */
export interface QwenCall { apiKey: string; baseUrl: string; model: string; system: string; input: unknown; fetch?: typeof fetch; timeoutMs?: number }

export async function callQwen(o: QwenCall): Promise<{ output: any; model: string[] }> {
  const url = o.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const res = await (o.fetch ?? fetch)(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${o.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: o.model, messages: [{ role: 'system', content: o.system }, { role: 'user', content: JSON.stringify(o.input) }] }),
    signal: AbortSignal.timeout(o.timeoutMs ?? 900_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Qwen HTTP ${res.status}: ${text.slice(0, 300)}`);
  const body = JSON.parse(text);
  const content = String(body.choices?.[0]?.message?.content ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { output: JSON.parse(content), model: [String(body.model ?? o.model)] };
}

/** wrangler의 .dev.vars 형식(KEY=VALUE, # 주석, 따옴표 허용)을 읽는다 */
export function parseDevVars(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    out[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return out;
}
