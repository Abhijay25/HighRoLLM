import { freshShuffledDeck, draw } from '../deck.js';
import { evaluateHand, compareHands } from '../hand-evaluator.js';
import { SeededRNG } from '../rng.js';
import type {
  Card,
  GameEngine,
  Player,
  PokerAction,
  PokerPlayerState,
  PokerResult,
  PokerSpectatorView,
  PokerState,
  Pot,
} from '../types.js';

export class PokerEngine
  implements GameEngine<PokerState, PokerAction, PokerResult>
{
  private rng: SeededRNG | null = null;

  initialize(players: Player[], seed: number): PokerState {
    this.rng = new SeededRNG(seed);
    const deck = freshShuffledDeck(this.rng);

    const smallBlind = 25;
    const bigBlind = 50;

    const playerStates: PokerPlayerState[] = players.map((p, i) => ({
      id: p.id,
      chips: p.chips,
      holeCards: [],
      currentBet: 0,
      totalBetThisRound: 0,
      folded: false,
      allIn: false,
      seatIndex: i,
    }));

    const dealerIndex = 0;
    const sbIndex = players.length === 2 ? 0 : 1;
    const bbIndex = players.length === 2 ? 1 : 2;

    const state: PokerState = {
      phase: 'preflop',
      players: playerStates,
      communityCards: [],
      pots: [{ amount: 0, eligiblePlayerIds: players.map((p) => p.id) }],
      currentPlayerIndex: (bbIndex + 1) % players.length,
      dealerIndex,
      smallBlindIndex: sbIndex,
      bigBlindIndex: bbIndex,
      smallBlind,
      bigBlind,
      minRaise: bigBlind,
      deck,
      roundNumber: 1,
    };

    // Post blinds
    const s = postBlind(state, sbIndex, smallBlind);
    const s2 = postBlind(s, bbIndex, bigBlind);

    // Deal hole cards (2 each)
    const s3 = { ...s2, deck: [...s2.deck] };
    for (const p of s3.players) {
      p.holeCards = draw(s3.deck, 2);
    }

    return s3;
  }

  getValidActions(state: PokerState, playerId: string): PokerAction[] {
    const player = state.players.find((p) => p.id === playerId);
    if (!player || player.folded || player.allIn) return [];

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (currentPlayer?.id !== playerId) return [];

    const maxBet = Math.max(...state.players.map((p) => p.currentBet));
    const callAmount = maxBet - player.currentBet;
    const actions: PokerAction[] = [{ type: 'fold' }];

    if (callAmount === 0) {
      actions.push({ type: 'check' });
    } else {
      actions.push({ type: 'call', amount: Math.min(callAmount, player.chips) });
    }

    const minRaiseTotal = maxBet + state.minRaise;
    if (player.chips > callAmount) {
      actions.push({ type: 'raise', amount: minRaiseTotal });
      if (player.chips > callAmount) {
        actions.push({ type: 'all-in', amount: player.chips });
      }
    }

    return actions;
  }

  applyAction(state: PokerState, playerId: string, action: PokerAction): PokerState {
    const playerIndex = state.players.findIndex((p) => p.id === playerId);
    if (playerIndex === -1) throw new Error(`Player ${playerId} not found`);

    let s = deepCloneState(state);
    const player = s.players[playerIndex]!;

    switch (action.type) {
      case 'fold':
        player.folded = true;
        break;

      case 'check':
        break;

      case 'call': {
        const maxBet = Math.max(...s.players.map((p) => p.currentBet));
        const callAmt = Math.min(maxBet - player.currentBet, player.chips);
        player.chips -= callAmt;
        player.currentBet += callAmt;
        player.totalBetThisRound += callAmt;
        addToPot(s, callAmt, playerId);
        if (player.chips === 0) player.allIn = true;
        break;
      }

      case 'raise': {
        const raiseTotal = action.amount ?? (Math.max(...s.players.map((p) => p.currentBet)) + s.minRaise);
        const maxBet = Math.max(...s.players.map((p) => p.currentBet));
        const callAmt = maxBet - player.currentBet;
        const raiseExtra = raiseTotal - player.currentBet;
        const totalCost = Math.min(raiseExtra, player.chips);
        player.chips -= totalCost;
        player.currentBet += totalCost;
        player.totalBetThisRound += totalCost;
        s.minRaise = Math.max(s.minRaise, raiseTotal - maxBet - callAmt);
        addToPot(s, totalCost, playerId);
        if (player.chips === 0) player.allIn = true;
        break;
      }

      case 'all-in': {
        const allInAmt = player.chips;
        player.currentBet += allInAmt;
        player.totalBetThisRound += allInAmt;
        player.chips = 0;
        player.allIn = true;
        addToPot(s, allInAmt, playerId);
        break;
      }
    }

    s.lastAction = { playerId, action };
    s = advancePlayer(s);

    return s;
  }

  isRoundComplete(state: PokerState): boolean {
    if (state.phase === 'complete' || state.phase === 'showdown') return true;
    // All but one folded
    const active = state.players.filter((p) => !p.folded);
    return active.length <= 1;
  }

  resolveRound(state: PokerState): PokerResult {
    const activePlayers = state.players.filter((p) => !p.folded);

    if (activePlayers.length === 1) {
      const winner = activePlayers[0]!;
      const totalPot = state.pots.reduce((s, p) => s + p.amount, 0);
      return {
        winners: [{ playerId: winner.id, potAmount: totalPot }],
        playerHands: [],
        finalState: { ...state, phase: 'complete' },
      };
    }

    const hands = activePlayers.map((p) => ({
      playerId: p.id,
      hand: evaluateHand([...p.holeCards, ...state.communityCards]),
    }));

    const winners: PokerResult['winners'] = [];

    for (const pot of state.pots) {
      const eligible = hands.filter((h) => pot.eligiblePlayerIds.includes(h.playerId));
      eligible.sort((a, b) => compareHands(b.hand, a.hand));
      const topHand = eligible[0]!.hand;
      const potWinners = eligible.filter((h) => compareHands(h.hand, topHand) === 0);
      const share = Math.floor(pot.amount / potWinners.length);
      for (const w of potWinners) {
        winners.push({ playerId: w.playerId, potAmount: share, hand: w.hand });
      }
    }

    return {
      winners,
      playerHands: hands,
      finalState: { ...state, phase: 'complete' },
    };
  }

  getPlayerView(state: PokerState, playerId: string): PokerState {
    return {
      ...state,
      deck: [],
      players: state.players.map((p) => ({
        ...p,
        holeCards: p.id === playerId || state.phase === 'showdown' ? p.holeCards : [],
      })),
    };
  }

  getSpectatorView(state: PokerState): PokerSpectatorView {
    const { deck: _deck, ...rest } = state;
    return {
      ...rest,
      players: rest.players.map((p) => ({
        ...p,
        holeCards: rest.phase === 'showdown' ? p.holeCards : [],
      })),
    };
  }

  /** Deal community cards for flop/turn/river and advance phase */
  dealNextStreet(state: PokerState): PokerState {
    const s = deepCloneState(state);
    resetBettingRound(s);

    switch (s.phase) {
      case 'preflop':
        s.communityCards.push(...draw(s.deck, 3)); // flop
        s.phase = 'flop';
        break;
      case 'flop':
        s.communityCards.push(...draw(s.deck, 1)); // turn
        s.phase = 'turn';
        break;
      case 'turn':
        s.communityCards.push(...draw(s.deck, 1)); // river
        s.phase = 'river';
        break;
      case 'river':
        s.phase = 'showdown';
        break;
    }

    // Set first active player left of dealer to act
    s.currentPlayerIndex = firstToAct(s, (s.dealerIndex + 1) % s.players.length);
    return s;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function postBlind(state: PokerState, playerIndex: number, amount: number): PokerState {
  const s = deepCloneState(state);
  const player = s.players[playerIndex]!;
  const actual = Math.min(amount, player.chips);
  player.chips -= actual;
  player.currentBet = actual;
  player.totalBetThisRound = actual;
  if (player.chips === 0) player.allIn = true;
  addToPot(s, actual, player.id);
  return s;
}

function addToPot(state: PokerState, amount: number, _playerId: string): void {
  const mainPot = state.pots[0];
  if (mainPot) mainPot.amount += amount;
}

function advancePlayer(state: PokerState): PokerState {
  const active = state.players.filter((p) => !p.folded && !p.allIn);
  if (active.length <= 1) {
    // Betting done — check if we need more streets or just resolve
    return state;
  }

  const maxBet = Math.max(...state.players.map((p) => p.currentBet));
  let next = (state.currentPlayerIndex + 1) % state.players.length;
  let loops = 0;

  while (loops < state.players.length) {
    const p = state.players[next]!;
    if (!p.folded && !p.allIn && p.currentBet < maxBet) {
      return { ...state, currentPlayerIndex: next };
    }
    // Also need to act if not yet had a chance (e.g., big blind can raise)
    next = (next + 1) % state.players.length;
    loops++;
  }

  // Betting round complete — advance phase
  const s = deepCloneState(state);
  if (s.phase === 'river' || s.phase === 'showdown') {
    s.phase = 'showdown';
  }
  return s;
}

function firstToAct(state: PokerState, start: number): number {
  for (let i = 0; i < state.players.length; i++) {
    const idx = (start + i) % state.players.length;
    const p = state.players[idx]!;
    if (!p.folded && !p.allIn) return idx;
  }
  return start;
}

function resetBettingRound(state: PokerState): void {
  for (const p of state.players) {
    p.currentBet = 0;
    p.totalBetThisRound = 0;
  }
  state.minRaise = state.bigBlind;
}

function deepCloneState(state: PokerState): PokerState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      holeCards: [...p.holeCards],
    })),
    communityCards: [...state.communityCards],
    pots: state.pots.map((pot) => ({ ...pot, eligiblePlayerIds: [...pot.eligiblePlayerIds] })),
    deck: [...state.deck],
  };
}

export type { PokerState, PokerAction, PokerResult };
export type { Pot };
