import { ConfigError } from '../errors.js';
import type { Env } from '../config/env.js';
import type { LLMProvider } from './base.js';
import { OllamaProvider } from './ollama.js';
import { OpenAIProvider } from './openai.js';
import { AzureOpenAIProvider } from './azureOpenai.js';
import { AzureFoundryProvider } from './azureFoundry.js';
import { GoogleProvider } from './google.js';

/**
 * Creates and returns the appropriate LLMProvider based on the LLM_PROVIDER env var.
 * Throws ConfigError if the provider is unknown or required env vars are missing.
 */
export function createLLMProvider(env: Env): LLMProvider {
  switch (env.LLM_PROVIDER) {
    case 'ollama':
      return new OllamaProvider(env);

    case 'openai':
      if (!env.OPENAI_API_KEY) {
        throw new ConfigError(
          'LLM_PROVIDER=openai requires OPENAI_API_KEY to be set in .env'
        );
      }
      return new OpenAIProvider(env);

    case 'azure-openai':
      if (!env.AZURE_OPENAI_API_KEY || !env.AZURE_OPENAI_ENDPOINT || !env.AZURE_OPENAI_DEPLOYMENT) {
        throw new ConfigError(
          'LLM_PROVIDER=azure-openai requires AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, and AZURE_OPENAI_DEPLOYMENT in .env'
        );
      }
      return new AzureOpenAIProvider(env);

    case 'azure-foundry':
      if (!env.AZURE_FOUNDRY_PROJECT_ENDPOINT) {
        throw new ConfigError(
          'LLM_PROVIDER=azure-foundry requires AZURE_FOUNDRY_PROJECT_ENDPOINT in .env'
        );
      }
      return new AzureFoundryProvider(env);

    case 'google':
      if (!env.GOOGLE_API_KEY) {
        throw new ConfigError(
          'LLM_PROVIDER=google requires GOOGLE_API_KEY in .env'
        );
      }
      return new GoogleProvider(env);

    case 'webllm':
      throw new ConfigError(
        'LLM_PROVIDER=webllm is a browser-side provider only. Use one of: ollama, openai, azure-openai, azure-foundry, google for server-side crawl enrichment.'
      );

    case 'none':
      throw new ConfigError(
        'LLM_PROVIDER=none means no LLM enrichment will be performed. Set a valid provider to enable semantic enrichment.'
      );

    default: {
      const exhaustive: never = env.LLM_PROVIDER;
      throw new ConfigError(`Unknown LLM_PROVIDER: ${String(exhaustive)}`);
    }
  }
}
