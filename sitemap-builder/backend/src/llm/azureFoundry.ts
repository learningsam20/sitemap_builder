import { AIProjectClient } from '@azure/ai-projects';
import { DefaultAzureCredential } from '@azure/identity';
import { LLMProvider, type CompletionOptions } from './base.js';
import { LLMError } from '../errors.js';
import type { Env } from '../config/env.js';

export class AzureFoundryProvider extends LLMProvider {
  readonly name = 'azure-foundry';
  readonly model: string;
  private readonly projectEndpoint: string;
  private client: AIProjectClient | null = null;

  constructor(env: Env) {
    super();
    this.model = env.AZURE_FOUNDRY_MODEL;
    this.projectEndpoint = env.AZURE_FOUNDRY_PROJECT_ENDPOINT ?? '';
  }

  private getClient(): AIProjectClient {
    if (!this.client) {
      this.client = new AIProjectClient(
        this.projectEndpoint,
        new DefaultAzureCredential()
      );
    }
    return this.client;
  }

  async complete(
    prompt: string,
    system: string,
    options?: CompletionOptions
  ): Promise<string> {
    try {
      const client = this.getClient();
      const response = await (client as any).chatCompletions.create({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        temperature: options?.temperature ?? 0,
        max_tokens: options?.maxTokens ?? 1024,
        ...(options?.responseFormat === 'json_object'
          ? { response_format: { type: 'json_object' as const } }
          : {}),
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new LLMError('Azure Foundry returned an empty response');
      }
      return content;
    } catch (err) {
      if (err instanceof LLMError) throw err;
      throw new LLMError(`Azure Foundry request failed: ${(err as Error).message}`);
    }
  }

  async isAvailable(): Promise<boolean> {
    try {
      const client = this.getClient();
      // List deployments to check if model is available
      const deployments = client.deployments.list();
      for await (const deployment of deployments) {
        if (
          (deployment as { modelName?: string }).modelName === this.model ||
          (deployment as { name?: string }).name === this.model
        ) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }
}
