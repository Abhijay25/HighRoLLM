<script lang="ts">
  interface Card { suit: string; rank: string; }
  interface PokerPlayer {
    id: string; name: string; chips: number; currentBet: number;
    folded: boolean; allIn: boolean; holeCards: Card[]; seatIndex: number;
  }
  interface PokerTableState {
    phase: string;
    communityCards: Card[];
    pots: Array<{ amount: number }>;
    players: PokerPlayer[];
    currentPlayerIndex: number;
    validActions?: Array<{ type: string; amount?: number }>;
  }
  interface Props {
    tableId: string;
    tableState?: PokerTableState | null;
    userId?: string | null;
    onAction?: (action: { type: string; amount?: number }) => void;
  }

  let { tableId, tableState = null, userId = null, onAction }: Props = $props();

  const SUIT_SYMBOLS: Record<string, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
  const SUIT_COLOR: Record<string, string> = { hearts: 'text-neon-pink', diamonds: 'text-neon-pink', spades: 'text-neon-blue', clubs: 'text-neon-blue' };

  const potTotal = $derived((tableState?.pots ?? []).reduce((s, p) => s + p.amount, 0));
  const currentPlayer = $derived(tableState ? tableState.players[tableState.currentPlayerIndex] : null);
  const isUserTurn = $derived(!!userId && currentPlayer?.id === userId);
  const validActions = $derived(isUserTurn ? (tableState?.validActions ?? []) : []);

  let raiseAmount = $state(0);

  function cardColor(card: Card): string {
    return SUIT_COLOR[card.suit] ?? 'text-text-primary';
  }
</script>

<div class="flex flex-col h-full bg-casino-bg p-4 gap-4">
  <!-- Table felt -->
  <div class="flex-1 relative flex items-center justify-center">
    <div class="w-full max-w-2xl aspect-[2/1] bg-felt-green border-4 border-felt-dark rounded-[50%] relative flex items-center justify-center shadow-[0_0_60px_rgba(0,0,0,0.8)]">

      <!-- Pot -->
      <div class="absolute top-4 left-1/2 -translate-x-1/2 text-center">
        <div class="text-xs text-text-secondary">POT</div>
        <div class="text-lg font-bold text-neon-yellow glow-yellow">${potTotal.toLocaleString()}</div>
      </div>

      <!-- Community cards -->
      <div class="flex gap-2">
        {#if tableState && tableState.communityCards.length > 0}
          {#each tableState.communityCards as card}
            <div class="w-10 h-14 bg-white rounded-md flex flex-col items-center justify-center shadow-lg border border-gray-200">
              <span class="text-sm font-bold {cardColor(card)}">{card.rank}</span>
              <span class="text-base {cardColor(card)}">{SUIT_SYMBOLS[card.suit] ?? card.suit[0]}</span>
            </div>
          {/each}
        {:else}
          <div class="text-text-dim text-sm italic">
            {tableState ? 'Pre-flop' : 'Waiting for players...'}
          </div>
        {/if}
      </div>

      <!-- Phase badge -->
      {#if tableState}
        <div class="absolute bottom-4 left-1/2 -translate-x-1/2">
          <span class="text-xs uppercase tracking-widest text-neon-green glow-green">{tableState.phase}</span>
        </div>
      {/if}
    </div>

    <!-- Players around the table -->
    {#if tableState}
      {#each tableState.players as player, i}
        {@const angle = (i / tableState.players.length) * 360}
        {@const isActive = tableState.players[tableState.currentPlayerIndex]?.id === player.id}
        <div class="absolute flex flex-col items-center gap-1"
             style="transform: translate(-50%, -50%) rotate({angle}deg) translateY(-160px) rotate(-{angle}deg); left: 50%; top: 50%;">
          <!-- Player info -->
          <div class="bg-casino-card border rounded-lg px-2 py-1 text-center min-w-[80px]
                      {player.folded ? 'opacity-40' : ''}
                      {isActive ? 'border-neon-yellow shadow-[0_0_10px_rgba(255,230,0,0.4)]' : 'border-casino-border'}">
            <div class="text-xs font-medium {player.id === userId ? 'text-neon-blue' : 'text-text-primary'} truncate">
              {player.id === userId ? 'You' : player.name}
              {#if player.allIn}<span class="text-neon-pink text-xs ml-1">ALL IN</span>{/if}
            </div>
            <div class="text-xs text-text-secondary">${player.chips.toLocaleString()}</div>
            {#if player.currentBet > 0}
              <div class="text-xs text-neon-yellow">bet ${player.currentBet}</div>
            {/if}
          </div>

          <!-- Hole cards -->
          {#if player.holeCards.length > 0}
            <div class="flex gap-1">
              {#each player.holeCards as card}
                {#if card.rank}
                  <div class="w-7 h-10 bg-white rounded text-center flex flex-col items-center justify-center shadow">
                    <span class="text-xs font-bold {cardColor(card)}">{card.rank}</span>
                    <span class="text-xs {cardColor(card)}">{SUIT_SYMBOLS[card.suit] ?? '?'}</span>
                  </div>
                {:else}
                  <div class="w-7 h-10 bg-casino-card border border-casino-border rounded flex items-center justify-center text-text-dim text-xs">??</div>
                {/if}
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    {/if}
  </div>

  <!-- Action bar -->
  {#if isUserTurn && validActions.length > 0}
    <div class="bg-casino-surface border border-neon-yellow/30 rounded-xl p-3 flex items-center gap-3 flex-wrap">
      <span class="text-xs text-neon-yellow font-semibold uppercase tracking-wider">Your turn</span>
      {#each validActions as action}
        {#if action.type !== 'raise'}
          <button
            onclick={() => onAction?.({ type: action.type, amount: action.amount })}
            class="px-4 py-1.5 rounded-lg text-sm font-medium transition-colors
              {action.type === 'fold' ? 'bg-neon-pink/20 border border-neon-pink text-neon-pink hover:bg-neon-pink/30' :
               action.type === 'check' ? 'bg-casino-border text-text-primary hover:bg-casino-card' :
               'bg-neon-blue/20 border border-neon-blue text-neon-blue hover:bg-neon-blue/30'}"
          >
            {action.type}{action.amount ? ` $${action.amount}` : ''}
          </button>
        {/if}
      {/each}
      {#if validActions.some(a => a.type === 'raise')}
        {@const raiseAction = validActions.find(a => a.type === 'raise')!}
        <div class="flex items-center gap-2">
          <input
            type="number"
            bind:value={raiseAmount}
            min={raiseAction.amount ?? 0}
            class="w-24 bg-casino-card border border-casino-border rounded px-2 py-1 text-sm text-text-primary"
            placeholder="Amount"
          />
          <button
            onclick={() => onAction?.({ type: 'raise', amount: raiseAmount || raiseAction.amount })}
            class="px-4 py-1.5 rounded-lg text-sm font-medium bg-neon-green/20 border border-neon-green text-neon-green hover:bg-neon-green/30 transition-colors"
          >
            Raise
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>
