import type { PokerState, PokerAction, Card } from '@highrollm/engine';

export interface BotPersonality {
  name: string;
  badge: string;
  backstory: string;
  speechStyle: string;
  catchphrases: string[];
  traits: {
    daring: number;
    patience: number;
    bluffing: number;
    sociable: number;
    superstitious: number;
  };
  mood: string;
  memories: string[]; // recent summarized experiences
}

export interface PokerDecisionResult {
  action: PokerAction;
  chat?: string; // optional flavor text, null = bot stays quiet
}

const SUIT_SYMBOLS: Record<string, string> = {
  spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣',
};

function cardStr(c: Card): string {
  return `${c.rank}${SUIT_SYMBOLS[c.suit] ?? c.suit[0]}`;
}

function cardsStr(cards: Card[]): string {
  return cards.map(cardStr).join(' ');
}

/** Builds the system + user prompt for a poker decision. */
export function buildPokerPrompt(
  bot: BotPersonality,
  state: PokerState,
  validActions: PokerAction[],
  devMode: boolean,
): { system: string; user: string } {
  const player = state.players.find((p) => p.id === bot.name || p.seatIndex !== undefined);
  const potTotal = state.pots.reduce((s, p) => s + p.amount, 0);
  const maxBet = Math.max(...state.players.map((p) => p.currentBet));

  const actionsDesc = validActions.map((a) => {
    if (a.type === 'raise') return `raise (to ${a.amount ?? '?'})`;
    if (a.type === 'call') return `call ${a.amount ?? '?'}`;
    return a.type;
  }).join(', ');

  const boardStr = state.communityCards.length
    ? `Board: ${cardsStr(state.communityCards)}`
    : 'Board: (pre-flop, no community cards yet)';

  const activeOpponents = state.players.filter(
    (p) => !p.folded && p.id !== (player?.id ?? ''),
  );
  const opponentSummary = activeOpponents
    .map((p) => `${p.id} ($${p.chips} chips, bet $${p.currentBet})`)
    .join('; ');

  const myCards = player ? cardsStr(player.holeCards) : '?? ??';

  if (devMode) {
    // Compact mode: minimal context, saves tokens
    const system = `You are ${bot.name}, a poker player. Trait scores (0-1): daring=${bot.traits.daring.toFixed(1)}, bluffing=${bot.traits.bluffing.toFixed(1)}, patience=${bot.traits.patience.toFixed(1)}. Mood: ${bot.mood}.`;

    const user = `POKER STATE
Phase: ${state.phase} | Pot: $${potTotal} | ${boardStr}
My cards: ${myCards} | My chips: $${player?.chips ?? 0} | My bet: $${player?.currentBet ?? 0}
Opponents: ${opponentSummary || 'none'}
Valid actions: ${actionsDesc}

Respond with ONLY valid JSON: {"action":{"type":"fold|check|call|raise|all-in","amount":NUMBER_OR_NULL},"chat":null}
For raise, set amount to the total bet. chat can be a short quip or null.`;

    return { system, user };
  }

  // Full mode
  const system = `You are ${bot.name}, a ${bot.badge} poker player at a casino.
Personality: ${bot.backstory}
Speech style: ${bot.speechStyle}
Catchphrases: ${bot.catchphrases.join(' | ')}
Traits (0=low, 1=high): daring=${bot.traits.daring.toFixed(2)}, patience=${bot.traits.patience.toFixed(2)}, bluffing=${bot.traits.bluffing.toFixed(2)}, sociable=${bot.traits.sociable.toFixed(2)}
Current mood: ${bot.mood}
${bot.memories.length ? `Recent experiences:\n${bot.memories.slice(-3).map((m) => `- ${m}`).join('\n')}` : ''}`;

  const user = `Current hand:
Phase: ${state.phase} | Pot: $${potTotal}
${boardStr}
My hole cards: ${myCards}
My chips: $${player?.chips ?? 0} | My current bet: $${player?.currentBet ?? 0}
Opponents: ${opponentSummary || 'none active'}
Valid actions: ${actionsDesc}

Make your decision. Respond ONLY with valid JSON (no markdown):
{"action":{"type":"fold|check|call|raise|all-in","amount":NUMBER_OR_NULL},"chat":"optional short in-character quip or null"}

Your action must be one of: ${validActions.map((a) => a.type).join(', ')}
If raising, set amount to the total raise-to amount (not the extra).`;

  return { system, user };
}

/** Parse LLM response into a PokerDecisionResult. Falls back to fold on parse error. */
export function parsePokerDecision(
  raw: string,
  validActions: PokerAction[],
): PokerDecisionResult {
  try {
    // Strip markdown code fences if present
    const cleaned = raw.replace(/```(?:json)?/g, '').trim();
    const parsed = JSON.parse(cleaned) as {
      action: { type: string; amount?: number | null };
      chat?: string | null;
    };

    const type = parsed.action?.type as PokerAction['type'];
    const validTypes = validActions.map((a) => a.type);

    if (!validTypes.includes(type)) {
      // Fall back to first valid action (usually fold)
      return { action: validActions[0]! };
    }

    const action: PokerAction = { type };
    if ((type === 'raise' || type === 'call') && parsed.action.amount != null) {
      action.amount = parsed.action.amount;
    }

    return {
      action,
      chat: parsed.chat ?? undefined,
    };
  } catch {
    return { action: validActions[0] ?? { type: 'fold' } };
  }
}
