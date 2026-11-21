import type { LanguageModel } from 'ai';

/**
 * Resolve "provider:model-id" into an AI SDK model.
 *   anthropic:<model-id>  needs ANTHROPIC_API_KEY
 *   openai:<model-id>     needs OPENAI_API_KEY
 *   mock:smoke            offline scripted model for testing the pipeline
 * Model ids are passed through unchanged, so new models work without code changes.
 */
export async function resolveModel(spec: string): Promise<LanguageModel> {
  const idx = spec.indexOf(':');
  if (idx < 1) throw new Error(`Model must look like "provider:model-id", got "${spec}"`);
  const provider = spec.slice(0, idx);
  const id = spec.slice(idx + 1);
  switch (provider) {
    case 'anthropic': {
      const { anthropic } = await import('@ai-sdk/anthropic');
      return anthropic(id);
    }
    case 'openai': {
      const { openai } = await import('@ai-sdk/openai');
      return openai(id);
    }
    case 'mock': {
      const { createSmokeModel } = await import('./mock.ts');
      return createSmokeModel();
    }
    default:
      throw new Error(`Unknown provider "${provider}". Supported: anthropic, openai, mock`);
  }
}
