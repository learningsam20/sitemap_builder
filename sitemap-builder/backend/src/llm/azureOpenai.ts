import { AzureOpenAI } from 'openai';
import { LLMProvider, type CompletionOptions } from './base.js';
import { LLMError } from '../errors.js';
import type { Env } from '../config/env.js';

export class AzureOpenAIProvider extends LLMProvider {
  readonly name = 'azure-openai';
  readonly model: string;
  private readonly client: AzureOpenAI;

  constructor(env: Env) {
    super();
    this.model = env.AZURE_OPENAI_DEPLOYMENT ?? env.OPENAI_MODEL;
    this.client = new AzureOpenAI({
      apiKey: env.AZURE_OPENAI_API_KEY,
      endpoint: env.AZURE_OPENAI_ENDPOINT,
      deployment: env.AZURE_OPENAI_DEPLOYMENT,
      apiVersion: env.AZURE_OPENAI_API_VERSION,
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
        throw new LLMError('Azure OpenAI returned an empty response');
      }
      return content;
    } catch (err) {
      if (err instanceof LLMError) throw err;
      throw new LLMError(`Azure OpenAI request failed: ${(err as Error).message}`);
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      // Attempt a minimal completion to verify availability
      await this.client.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
      });
      return true;
    } catch {
      return false;
    }
  }
}
