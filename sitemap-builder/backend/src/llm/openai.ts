import OpenAI from 'openai';
import { LLMProvider, type CompletionOptions } from './base.js';
import { LLMError } from '../errors.js';
import type { Env } from '../config/env.js';

export class OpenAIProvider extends LLMProvider {
  readonly name = 'openai';
  readonly model: string;
  private readonly client: OpenAI;

  constructor(env: Env) {
    super();
    this.model = env.OPENAI_MODEL;
    this.client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL,
    });
  }

  async complete(
    prompt: string,
    system: string,
    options?: CompletionOptions
  ): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        temperature: options?.temperature ?? 0,
        max_tokens: options?.maxTokens ?? 1024,
        ...(options?.responseFormat === 'json_object'
          ? { response_format: { type: 'json_object' } }
          : {}),
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new LLMError('OpenAI returned an empty response');
      }
      return content;
    } catch (err) {
      if (err instanceof LLMError) throw err;
      throw new LLMError(`OpenAI request failed: ${(err as Error).message}`);
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      const models = await this.client.models.list();
      return models.data.some((m) => m.id === this.model || m.id.includes(this.model));
    } catch {
      return false;
    }
  }
}
