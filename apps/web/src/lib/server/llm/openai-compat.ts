import type { LLMMessage, LLMOptions, LLMProvider } from './provider.js';

/** Generic OpenAI-compatible REST adapter (OpenRouter, OpenAI, custom endpoints). */
export class OpenAICompatProvider implements LLMProvider {
  name: string;
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor(name: string, baseUrl: string, apiKey: string, model: string) {
    this.name = name;
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.model = model;
  }

  async generate(messages: LLMMessage[], options: LLMOptions = {}): Promise<string> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 256,
      }),
    });
    if (!res.ok) throw new Error(`${this.name} error: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { choices?: [{ message?: { content?: string } }] };
    return data.choices?.[0]?.message?.content ?? '';
  }
}
