import type { LanguageModel } from 'ai';

/**
 * Resolve "provider:model-id" into an AI SDK model.
 *
 *   anthropic:<model-id>   ANTHROPIC_API_KEY   (paid)
 *   openai:<model-id>      OPENAI_API_KEY      (paid)
 *   google:<model-id>      GOOGLE_GENERATIVE_AI_API_KEY  (free tier via Google AI Studio)
 *   groq:<model-id>        GROQ_API_KEY        (free tier, open models)
 *   openrouter:<model-id>  OPENROUTER_API_KEY  (":free" models cost nothing)
 *   mock:smoke             offline scripted model for testing the pipeline
 *
 * Model ids are passed through unchanged, so new models work without code changes.
 */
export async function resolveModel(spec: string): Promise<LanguageModel> {
  const idx = spec.indexOf(':');
  if (idx < 1) throw new Error(`Model must look like "provider:model-id", got "${spec}"`);
  const provider = spec.slice(0, idx);
  const id = spec.slice(idx + 1);

  const requireKey = (name: string, where: string) => {
    if (!process.env[name]) throw new Error(`Missing ${name}. Add it to .env (get a key at ${where}).`);
    return process.env[name]!;
  };

  switch (provider) {
    case 'anthropic': {
      requireKey('ANTHROPIC_API_KEY', 'console.anthropic.com');
      const { anthropic } = await import('@ai-sdk/anthropic');
      return anthropic(id);
    }
    case 'openai': {
      requireKey('OPENAI_API_KEY', 'platform.openai.com');
      const { openai } = await import('@ai-sdk/openai');
      return openai(id);
    }
    case 'google': {
      requireKey('GOOGLE_GENERATIVE_AI_API_KEY', 'aistudio.google.com');
      const { google } = await import('@ai-sdk/google');
      return google(id);
    }
    case 'groq':
    case 'openrouter': {
      const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible');
      const cfg =
        provider === 'groq'
          ? { baseURL: 'https://api.groq.com/openai/v1', key: requireKey('GROQ_API_KEY', 'console.groq.com/keys') }
          : { baseURL: 'https://openrouter.ai/api/v1', key: requireKey('OPENROUTER_API_KEY', 'openrouter.ai/keys') };
      return createOpenAICompatible({ name: provider, baseURL: cfg.baseURL, apiKey: cfg.key })(id);
    }
    case 'mock': {
      const { createSmokeModel } = await import('./mock.ts');
      return createSmokeModel();
    }
    default:
      throw new Error(`Unknown provider "${provider}". Supported: anthropic, openai, google, groq, openrouter, mock`);
  }
}
