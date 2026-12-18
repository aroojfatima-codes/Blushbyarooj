import type { Env } from '../config/env';
import { AppError } from '../http/errors';
import { log } from '../log';

export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export type Message =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export interface ToolSpec { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } }
export interface LlmClient {
  complete(messages: Message[], tools: ToolSpec[]): Promise<{ content: string | null; toolCalls: ToolCall[] }>;
}

const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const busy = () => new AppError(503, 'ai_unavailable', 'Roojiee AI is busy right now. Please try again in a moment');

/**
 * Groq chat completions with tool calling. GROQ_MODELS is a list: when Groq has retired a model,
 * or the account has no access to it, the next one is used and remembered.
 */
export class GroqClient implements LlmClient {
  private at = 0;
  constructor(private readonly env: Pick<Env, 'GROQ_API_KEY' | 'GROQ_MODELS' | 'GROQ_BASE_URL' | 'GROQ_TIMEOUT_MS'>) {}

  get model() { return this.env.GROQ_MODELS[this.at]; }

  async complete(messages: Message[], tools: ToolSpec[]) {
    if (!this.env.GROQ_API_KEY) throw new AppError(503, 'ai_not_configured', 'Roojiee AI is not set up yet');
    let retries = 2, strict = false;
    for (;;) {
      const model = this.model;
      if (!model) { this.at = 0; throw busy(); }
      let res: Response;
      try {
        res = await fetch(`${this.env.GROQ_BASE_URL}/chat/completions`, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(this.env.GROQ_TIMEOUT_MS),
          headers: { authorization: `Bearer ${this.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model, messages, temperature: strict ? 0 : 0.3, max_completion_tokens: 1200,
            ...(model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
            ...(tools.length && { tools, tool_choice: 'auto' }),
          }),
        });
      } catch (err) {
        if (retries-- > 0) { await wait(400); continue; }
        log.error({ reason: (err as Error).name }, 'Groq could not be reached');
        throw busy();
      }
      const json = (await res.json().catch(() => ({}))) as {
        choices?: { message: { content: string | null; tool_calls?: ToolCall[] } }[];
        error?: { message?: string; code?: string };
      };
      if (res.ok && json.choices?.[0]) {
        const m = json.choices[0].message;
        return { content: m.content, toolCalls: m.tool_calls ?? [] };
      }
      const code = json.error?.code ?? '';
      if (res.status === 404 || /model_(not_found|decommissioned|not_active|terms_required|permission)/.test(code)) {
        log.warn({ model, code, next: this.env.GROQ_MODELS[this.at + 1] }, 'this Groq model is not available, trying the next one');
        this.at += 1;
        continue;
      }
      if (code === 'tool_use_failed' && !strict) { strict = true; continue; } // the model wrote a broken tool call: ask once more
      if ((res.status === 429 || res.status >= 500) && retries-- > 0) {
        await wait(Math.min(Number(res.headers.get('retry-after') ?? 1) * 1000, 5000));
        continue;
      }
      log.error({ status: res.status, code, model }, res.status === 401 ? 'Groq refused GROQ_API_KEY' : 'Groq request failed');
      throw busy();
    }
  }
}
