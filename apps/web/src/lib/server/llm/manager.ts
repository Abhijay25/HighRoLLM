import { detectProvider, DEFAULT_MODELS, type LLMProvider, type ProviderName } from './provider.js';
import { GroqProvider } from './groq.js';
import { OllamaProvider } from './ollama.js';
import { OpenAICompatProvider } from './openai-compat.js';
import { env } from '$env/dynamic/private';

/** Concurrency cap to avoid rate-limit 429s. */
const MAX_CONCURRENT = 3;

class LLMManager {
  private _provider: LLMProvider | null = null;
  private queue: Array<() => Promise<void>> = [];
  private active = 0;
  /** When set, all LLM calls are rejected until this timestamp. */
  private rateLimitUntil = 0;

  /** Lazy-init: uses SvelteKit $env which is guaranteed loaded. */
  private get provider(): LLMProvider {
    if (!this._provider) this._provider = this.build();
    return this._provider;
  }

  private build(): LLMProvider {
    const name = (env.LLM_PROVIDER as ProviderName | undefined) ?? detectProvider(env);
    const model = env.LLM_MODEL ?? DEFAULT_MODELS[name];

    console.log(`[LLM] Initializing provider: ${name}, model: ${model}`);

    switch (name) {
      case 'groq':
        return new GroqProvider(env.GROQ_API_KEY!, model);
      case 'openrouter':
        return new OpenAICompatProvider(
          'openrouter',
          'https://openrouter.ai/api/v1',
          env.OPENROUTER_API_KEY!,
          model,
        );
      case 'anthropic':
        return new OpenAICompatProvider(
          'anthropic',
          'https://openrouter.ai/api/v1',
          env.OPENROUTER_API_KEY ?? env.ANTHROPIC_API_KEY!,
          model,
        );
      case 'openai':
        return new OpenAICompatProvider(
          'openai',
          'https://api.openai.com/v1',
          env.OPENAI_API_KEY!,
          model,
        );
      case 'ollama':
      default:
        return new OllamaProvider(model, env.OLLAMA_BASE_URL);
    }
  }

  /** Generate with queue — caps concurrency to MAX_CONCURRENT. */
  generate(messages: Parameters<LLMProvider['generate']>[0], options?: Parameters<LLMProvider['generate']>[1]): Promise<string> {
    // Fast-reject during rate limit cooldown
    if (this.rateLimitUntil > Date.now()) {
      return Promise.reject(new Error('Rate limited — backing off'));
    }

    return new Promise((resolve, reject) => {
      const task = async () => {
        try {
          resolve(await this.provider.generate(messages, options));
        } catch (err: unknown) {
          // Detect 429 and set backoff
          if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 429) {
            const retryAfter = (err as { headers?: Headers }).headers?.get?.('retry-after');
            const backoffMs = retryAfter ? parseInt(retryAfter, 10) * 1000 : 120_000;
            this.rateLimitUntil = Date.now() + backoffMs;
            console.warn(`[LLM] Rate limited — backing off for ${Math.round(backoffMs / 1000)}s`);
            // Drain remaining queued tasks with rejection
            while (this.queue.length > 0) {
              this.queue.shift();
            }
          }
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
