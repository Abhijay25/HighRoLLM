import Groq from 'groq-sdk';
import type { LLMMessage, LLMOptions, LLMProvider } from './provider.js';

export class GroqProvider implements LLMProvider {
  name = 'groq';
  private client: Groq;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new Groq({ apiKey });
    this.model = model;
  }

  async generate(messages: LLMMessage[], options: LLMOptions = {}): Promise<string> {
    const res = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 256,
    });
    return res.choices[0]?.message?.content ?? '';
  }
}
