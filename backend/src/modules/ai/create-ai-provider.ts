import type { Config } from '../../config.js';
import type { AiProvider } from './ai-provider.js';
import { createDisabledProvider } from './disabled-provider.js';
import { createGeminiClient } from './gemini-client.js';
import { createGeminiProvider } from './gemini-provider.js';

export function createAiProvider(config: Config): AiProvider {
  if (!config.geminiApiKey) return createDisabledProvider();
  return createGeminiProvider(
    createGeminiClient({ apiKey: config.geminiApiKey, models: config.geminiModels }),
  );
}
