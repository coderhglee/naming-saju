/*
 * 작명가 LLM 호출: OpenAI 호환 Chat Completions(OpenAI SDK). baseURL·apiKey·model만 바꾸면 업체를 바꿀 수 있다.
 * 예) Alibaba Model Studio(Qwen): baseURL https://…/compatible-mode/v1, 키는 리전에 묶임.
 * 응답 본문은 JSON 계약(prompts/namer/*.md)을 따르며, 코드 블록 표시가 붙어 오면 뗀다.
 * options: 업체별 추가 요청 필드(예: Qwen의 enable_thinking)를 본문에 그대로 넣는다.
 */
import OpenAI from 'openai';

export interface CompatCall {
  apiKey: string; baseUrl: string; model: string; system: string; input: unknown;
  options?: Record<string, unknown>; fetch?: typeof fetch; timeoutMs?: number;
  /** 응답 본문이 JSON이 아니면 다시 요청하는 횟수(기본 2) */ formatRetries?: number;
}

export async function callOpenAICompatible(o: CompatCall): Promise<{ output: any; model: string[] }> {
  const client = new OpenAI({ apiKey: o.apiKey, baseURL: o.baseUrl, timeout: o.timeoutMs ?? 900_000, maxRetries: 2, ...(o.fetch ? { fetch: o.fetch } : {}) });
  const tries = (o.formatRetries ?? 2) + 1;
  for (let t = 1; ; t++) {
    const { content, model } = await once(client, o);
    try { return { output: JSON.parse(content), model }; }
    catch (e: any) { if (t >= tries) throw new Error(`LLM 응답이 JSON이 아님(${tries}번 시도): ${String(e.message).slice(0, 120)}`); }
  }
}

async function once(client: OpenAI, o: CompatCall): Promise<{ content: string; model: string[] }> {
  let res: OpenAI.Chat.Completions.ChatCompletion;
  try {
    res = await client.chat.completions.create({
      model: o.model,
      messages: [{ role: 'system', content: o.system }, { role: 'user', content: JSON.stringify(o.input) }],
      ...(o.options ?? {}),
    } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);
  } catch (e: any) {
    // SDK 오류 메시지에는 키가 들어가지 않지만, 혹시 몰라 지운다
    throw new Error(`LLM 호출 실패 ${e?.status ?? ''}: ${String(e?.message ?? e).split(o.apiKey).join('***').slice(0, 300)}`);
  }
  const content = String(res.choices?.[0]?.message?.content ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  return { content, model: [String(res.model ?? o.model)] };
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
