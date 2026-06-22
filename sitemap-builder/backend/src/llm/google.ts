import { GoogleGenAI } from '@google/genai';
import { LLMProvider, type CompletionOptions } from './base.js';
import { LLMError } from '../errors.js';
import type { Env } from '../config/env.js';

export class GoogleProvider extends LLMProvider {
  readonly name = 'google';
  readonly model: string;
  private readonly client: GoogleGenAI;

  constructor(env: Env) {
    super();
    this.model = env.GOOGLE_MODEL;
    this.client = new GoogleGenAI({ apiKey: env.GOOGLE_API_KEY ?? '' });
  }

  async complete(
    prompt: string,
    system: string,
    options?: CompletionOptions
  ): Promise<string> {
    try {
      const generativeModel = this.client.models;

      const contents = [
        { role: 'user', parts: [{ text: prompt }] },
      ];

      const config: Record<string, unknown> = {
        temperature: options?.temperature ?? 0,
        maxOutputTokens: options?.maxTokens ?? 1024,
        systemInstruction: system,
      };

      if (options?.responseFormat === 'json_object') {
        config['responseMimeType'] = 'application/json';
      }

      const response = await generativeModel.generateContent({
        model: this.model,
        contents,
        config,
      });

      const text = response.text;
      if (!text) {
        throw new LLMError('Google Gemini returned an empty response');
      }
      return text;
    } catch (err) {
      if (err instanceof LLMError) throw err;
      throw new LLMError(`Google Gemini request failed: ${(err as Error).message}`);
    }
  }

  async isAvailable(): Promise<boolean> {
    return true; // Simplified check to avoid undocumented API calls
  }
}
