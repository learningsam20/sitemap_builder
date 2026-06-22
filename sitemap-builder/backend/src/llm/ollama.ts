import { LLMProvider, type CompletionOptions } from './base.js';
import { LLMError } from '../errors.js';
import type { Env } from '../config/env.js';

interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  system?: string;
  stream: boolean;
  format?: string;
  options?: {
    temperature?: number;
    num_predict?: number;
  };
}

interface OllamaGenerateResponse {
  response: string;
  done: boolean;
  error?: string;
}

interface OllamaTagsResponse {
  models: Array<{ name: string; model: string }>;
}

export class OllamaProvider extends LLMProvider {
  readonly name = 'ollama';
  readonly model: string;
  private readonly baseUrl: string;

  constructor(env: Env) {
    super();
    this.baseUrl = env.OLLAMA_BASE_URL.replace(/\/$/, '');
    this.model = env.OLLAMA_MODEL;
  }

  async complete(
    prompt: string,
    system: string,
    options?: CompletionOptions
  ): Promise<string> {
    const body: OllamaGenerateRequest = {
      model: this.model,
      prompt,
      system,
      stream: false,
      options: {
        temperature: options?.temperature ?? 0,
        num_predict: options?.maxTokens ?? 1024,
      },
    };

    if (options?.responseFormat === 'json_object') {
      body.format = 'json';
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new LLMError(`Ollama request failed: ${(err as Error).message}`);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new LLMError(`Ollama returned HTTP ${res.status}: ${text}`);
    }

    const data = (await res.json()) as OllamaGenerateResponse;

    if (data.error) {
      throw new LLMError(`Ollama error: ${data.error}`);
    }

    return data.response;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      if (!res.ok) return false;
      const data = (await res.json()) as OllamaTagsResponse;
      const models = data.models ?? [];
      return models.some(
        (m) =>
          m.name === this.model ||
          m.model === this.model ||
          m.name.startsWith(this.model.split(':')[0])
      );
    } catch {
      return false;
    }
  }
}
