import { detectProvider, DEFAULT_MODELS, type LLMProvider, type ProviderName } from './provider.js';
import { GroqProvider } from './groq.js';
import { OllamaProvider } from './ollama.js';
import { OpenAICompatProvider } from './openai-compat.js';

/** Concurrency cap to avoid rate-limit 429s. */
const MAX_CONCURRENT = 3;

class LLMManager {
  private _provider: LLMProvider | null = null;
  private queue: Array<() => Promise<void>> = [];
  private active = 0;

  /** Lazy-init: env vars may not be loaded at module-load time (Vite/SvelteKit). */
  private get provider(): LLMProvider {
    if (!this._provider) this._provider = this.build();
    return this._provider;
  }

  private build(): LLMProvider {
    const name = (process.env.LLM_PROVIDER as ProviderName | undefined) ?? detectProvider();
    const model = process.env.LLM_MODEL ?? DEFAULT_MODELS[name];

    switch (name) {
      case 'groq':
        return new GroqProvider(process.env.GROQ_API_KEY!, model);
      case 'openrouter':
        return new OpenAICompatProvider(
          'openrouter',
          'https://openrouter.ai/api/v1',
          process.env.OPENROUTER_API_KEY!,
          model,
        );
      case 'anthropic':
        // Use OpenAI-compatible messages endpoint via OpenRouter proxy
        // Full Anthropic SDK adapter can be added in Phase 5
        return new OpenAICompatProvider(
          'anthropic',
          'https://openrouter.ai/api/v1',
          process.env.OPENROUTER_API_KEY ?? process.env.ANTHROPIC_API_KEY!,
          model,
        );
      case 'openai':
        return new OpenAICompatProvider(
          'openai',
          'https://api.openai.com/v1',
          process.env.OPENAI_API_KEY!,
          model,
        );
      case 'ollama':
      default:
        return new OllamaProvider(model, process.env.OLLAMA_BASE_URL);
    }
  }

  /** Generate with queue — caps concurrency to MAX_CONCURRENT. */
  generate(messages: Parameters<LLMProvider['generate']>[0], options?: Parameters<LLMProvider['generate']>[1]): Promise<string> {
    return new Promise((resolve, reject) => {
      const task = async () => {
        try {
          resolve(await this.provider.generate(messages, options));
        } catch (err) {
          reject(err);
        } finally {
          this.active--;
          this.flush();
        }
      };

      this.queue.push(task);
      this.flush();
    });
  }

  private flush() {
    while (this.active < MAX_CONCURRENT && this.queue.length > 0) {
      const task = this.queue.shift()!;
      this.active++;
      task();
    }
  }

  get providerName(): string {
    return this.provider.name;
  }
}

export const llm = new LLMManager();
