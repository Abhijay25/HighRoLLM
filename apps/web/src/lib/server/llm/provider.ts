export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMOptions {
  temperature?: number;
  maxTokens?: number;
}

export interface LLMProvider {
  name: string;
  generate(messages: LLMMessage[], options?: LLMOptions): Promise<string>;
}

export type ProviderName = 'groq' | 'openrouter' | 'anthropic' | 'openai' | 'ollama';

/** Auto-detects available providers from env vars, returns first available. */
export function detectProvider(): ProviderName {
  if (process.env.GROQ_API_KEY) return 'groq';
  if (process.env.OPENROUTER_API_KEY) return 'openrouter';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'ollama';
}

/** Default model per provider */
export const DEFAULT_MODELS: Record<ProviderName, string> = {
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'deepseek/deepseek-chat:free',
  anthropic: 'claude-haiku-4-5-20251001',
  openai: 'gpt-4o-mini',
  ollama: 'llama3',
};
