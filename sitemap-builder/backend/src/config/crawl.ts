import { readFileSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';
import { z } from 'zod';
import { ConfigError } from '../errors.js';

export const LoginStepSchema = z.object({
  action: z.enum([
    'navigate',
    'fill',
    'click',
    'waitForSelector',
    'waitForURL',
    'pressKey',
    'waitSeconds',
  ]),
  selector: z.string().optional(),
  value: z.string().optional(),
  url: z.string().optional(),
  key: z.string().optional(),
  timeoutMs: z.number().default(30000),
});

export type LoginStep = z.infer<typeof LoginStepSchema>;

export const AuthConfigSchema = z.object({
  mode: z.enum(['none', 'manual', 'scripted']).default('none'),
  loginUrl: z.string().url().optional(),
  successUrlContains: z.string().optional(),
  successSelector: z.string().optional(),
  timeoutSeconds: z.number().default(300),
  steps: z.array(LoginStepSchema).default([]),
  mfaPause: z.boolean().default(false),
  reuseSession: z.boolean().default(true),
});

export type AuthConfig = z.infer<typeof AuthConfigSchema>;

export const InteractionRecipeSchema = z.object({
  urlPattern: z.string(),
  steps: z.array(
    z.object({
      action: z.enum(['click', 'waitForSelector', 'waitSeconds', 'pressKey']),
      selector: z.string().optional(),
      key: z.string().optional(),
      seconds: z.number().optional(),
      timeoutMs: z.number().default(5000),
    })
  ),
});

export type InteractionRecipe = z.infer<typeof InteractionRecipeSchema>;

export const CrawlConfigSchema = z.object({
  seedUrl: z.union([z.string().url(), z.array(z.string().url())]),
  allowedDomains: z.array(z.string()).default([]),
  deniedUrlPatterns: z.array(z.string()).default([]),
  maxDepth: z.number().int().min(0).default(3),
  maxPages: z.number().int().min(1).default(100),
  concurrency: z.number().int().min(1).max(5).default(1),
  authMode: z.enum(['none', 'manual', 'scripted']).default('none'),
  scanType: z.enum(['Pages Only', 'Pages and Controls']).default('Pages and Controls'),
  useLlm: z.boolean().default(true),
  auth: AuthConfigSchema.optional(),
  includeQueryParams: z.boolean().default(false),
  includeHidden: z.boolean().default(false),
  screenshots: z.boolean().default(false),
  outputDir: z.string().default('./artifacts'),
  interactionRecipes: z.array(InteractionRecipeSchema).default([]),
  forceRevisit: z.boolean().default(false),
  userAgent: z.string().optional(),
  viewportWidth: z.number().default(1280),
  viewportHeight: z.number().default(800),
  navigationTimeoutMs: z.number().default(30000),
  waitForNetworkIdle: z.boolean().default(true),
});

export type CrawlConfig = z.infer<typeof CrawlConfigSchema>;

/**
 * Loads and validates a crawl config YAML file.
 * @param configPath Optional path to config.yaml. If omitted, returns defaults.
 * @param overrides Optional partial config overrides applied after loading.
 */
export function loadCrawlConfig(
  configPath?: string,
  overrides?: Partial<CrawlConfig>
): CrawlConfig {
  let rawConfig: unknown = {};

  if (configPath) {
    try {
      const content = readFileSync(configPath, 'utf-8');
      rawConfig = yamlLoad(content) ?? {};
    } catch (err) {
      throw new ConfigError(
        `Failed to load crawl config from "${configPath}": ${(err as Error).message}`
      );
    }
  }

  const merged = { ...(rawConfig as object), ...(overrides ?? {}) };
  const result = CrawlConfigSchema.safeParse(merged);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new ConfigError(`Invalid crawl configuration:\n${issues}`);
  }

  const config = result.data;

  // Default allowedDomains to the seed URL domain if not specified
  if (config.allowedDomains.length === 0) {
    const seeds = Array.isArray(config.seedUrl) ? config.seedUrl : [config.seedUrl];
    config.allowedDomains = seeds.map((u) => new URL(u).hostname);
  }

  return config;
}
