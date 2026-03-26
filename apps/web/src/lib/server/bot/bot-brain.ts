import { llm } from '../llm/manager.js';
import { buildPokerPrompt, parsePokerDecision, type BotPersonality, type PokerDecisionResult } from '../llm/prompt-builder.js';
import type { PokerState, PokerAction } from '@highrollm/engine';

const DEV_MODE = process.env.DEV_MODE === 'true' || process.env.NODE_ENV === 'development';

export class BotBrain {
  async decidePoker(
    bot: BotPersonality,
    state: PokerState,
    validActions: PokerAction[],
  ): Promise<PokerDecisionResult> {
    if (validActions.length === 0) return { action: { type: 'fold' } };

    const { system, user } = buildPokerPrompt(bot, state, validActions, DEV_MODE);

    try {
      const raw = await llm.generate(
        [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        { temperature: 0.8, maxTokens: DEV_MODE ? 128 : 256 },
      );

      const result = parsePokerDecision(raw, validActions);

      // Suppress chat if: dev mode has chat disabled, or personality roll fails
      if (DEV_MODE || !this.shouldChat(bot)) {
        result.chat = undefined;
      }

      return result;
    } catch (err) {
      console.error(`[BotBrain] LLM error for ${bot.name}:`, err);
      // Graceful fallback: use simple heuristic
      return this.heuristicDecide(bot, state, validActions);
    }
  }

  /** Simple heuristic fallback when LLM is unavailable */
  private heuristicDecide(
    bot: BotPersonality,
    _state: PokerState,
    validActions: PokerAction[],
  ): PokerDecisionResult {
    const types = validActions.map((a) => a.type);

    // Daring bots prefer raise, cautious prefer check/call
    if (bot.traits.daring > 0.7 && types.includes('raise')) {
      const raise = validActions.find((a) => a.type === 'raise')!;
      return { action: raise };
    }
    if (types.includes('check')) return { action: { type: 'check' } };
    if (types.includes('call')) return { action: validActions.find((a) => a.type === 'call')! };
    return { action: validActions[0]! };
  }

  /** Probability-based chat suppression based on personality sociability. */
  private shouldChat(bot: BotPersonality): boolean {
    return Math.random() < bot.traits.sociable * 0.7;
  }
}

export const botBrain = new BotBrain();
