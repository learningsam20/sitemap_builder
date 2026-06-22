import type { ZodSchema } from 'zod';
import { LLMError } from '../errors.js';

export interface CompletionOptions {
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'text' | 'json_object';
}

export abstract class LLMProvider {
  abstract readonly name: string;
  abstract readonly model: string;

  abstract complete(
    prompt: string,
    system: string,
    options?: CompletionOptions
  ): Promise<string>;

  abstract isAvailable(): Promise<boolean>;
}

/**
 * Parses a JSON LLM response and validates it against a Zod schema.
 * Strips markdown code fences if present.
 */
export function parseJSONResponse<T>(response: string, schema: ZodSchema<T>): T {
  // Strip markdown code fences
  let cleaned = response.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new LLMError(
      `LLM response is not valid JSON: ${(err as Error).message}\nResponse: ${cleaned.slice(0, 200)}`
    );
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new LLMError(`LLM response failed schema validation: ${issues}`);
  }

  return result.data;
}
