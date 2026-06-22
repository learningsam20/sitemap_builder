import { config as dotenvConfig } from 'dotenv';
import { z } from 'zod';
import { ConfigError } from '../errors.js';

export const EnvSchema = z.object({
  // LLM Provider selection
  LLM_PROVIDER: z
    .enum(['ollama', 'openai', 'azure-openai', 'azure-foundry', 'google', 'webllm', 'none'])
    .default('ollama'),

  // Ollama
  OLLAMA_BASE_URL: z.string().url().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('qwen3.5:2b'),

  // OpenAI
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),

  // Azure OpenAI
  AZURE_OPENAI_API_KEY: z.string().optional(),
  AZURE_OPENAI_ENDPOINT: z.string().optional(),
  AZURE_OPENAI_DEPLOYMENT: z.string().optional(),
  AZURE_OPENAI_API_VERSION: z.string().default('2025-01-01-preview'),

  // Azure AI Foundry
  AZURE_FOUNDRY_PROJECT_ENDPOINT: z.string().optional(),
  AZURE_FOUNDRY_MODEL: z.string().default('Phi-4'),

  // Google Gemini
  GOOGLE_API_KEY: z.string().optional(),
  GOOGLE_MODEL: z.string().default('gemini-2.0-flash'),

  // WebLLM (browser-side only)
  WEBLLM_MODEL: z.string().default('Phi-4-mini-instruct-q4f16_1-MLC'),

  // Crawl defaults
  LLM_CACHE_TTL_HOURS: z.coerce.number().default(72),
  LLM_TEMPERATURE: z.coerce.number().default(0),
  ENRICHMENT_CONCURRENCY: z.coerce.number().default(5),

  // Server
  UI_PORT: z.coerce.number().default(3000),
  UI_HOST: z.string().default('localhost'),

  // Storage
  DB_PATH: z.string().default('./artifacts/site_map.db'),
  SESSION_PATH: z.string().default('./artifacts/session.json'),

  // Session encryption
  ENCRYPT_SESSION: z
    .string()
    .transform((v) => v === 'true')
    .pipe(z.boolean())
    .default('false'),
  SESSION_PASSPHRASE: z.string().optional(),

  // Redact patterns (comma-separated regex strings)
  REDACT_PATTERNS: z.string().optional(),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),

  // Fallback provider
  LLM_PROVIDER_FALLBACK: z
    .enum(['ollama', 'openai', 'azure-openai', 'azure-foundry', 'google', 'none'])
    .optional(),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Loads and validates environment variables from a .env file.
 * @param envPath Optional path to the .env file. Defaults to process working directory.
 */
export function loadEnv(envPath?: string): Env {
  dotenvConfig({ path: envPath ?? '.env', override: false });

  const result = EnvSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new ConfigError(`Invalid environment configuration:\n${issues}`);
  }

  const env = result.data;

  // Validate provider-specific required vars
  validateProviderConfig(env);

  return env;
}

function validateProviderConfig(env: Env): void {
  switch (env.LLM_PROVIDER) {
    case 'openai':
      if (!env.OPENAI_API_KEY) {
        throw new ConfigError(
          'LLM_PROVIDER=openai requires OPENAI_API_KEY to be set in .env'
        );
      }
      break;
    case 'azure-openai':
      if (!env.AZURE_OPENAI_API_KEY || !env.AZURE_OPENAI_ENDPOINT || !env.AZURE_OPENAI_DEPLOYMENT) {
        throw new ConfigError(
          'LLM_PROVIDER=azure-openai requires AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, and AZURE_OPENAI_DEPLOYMENT to be set in .env'
        );
      }
      break;
    case 'azure-foundry':
      if (!env.AZURE_FOUNDRY_PROJECT_ENDPOINT) {
        throw new ConfigError(
          'LLM_PROVIDER=azure-foundry requires AZURE_FOUNDRY_PROJECT_ENDPOINT to be set in .env'
        );
      }
      break;
    case 'google':
      if (!env.GOOGLE_API_KEY) {
        throw new ConfigError(
          'LLM_PROVIDER=google requires GOOGLE_API_KEY to be set in .env'
        );
      }
      break;
    default:
      // ollama, webllm, none — no required credentials
      break;
  }
}
