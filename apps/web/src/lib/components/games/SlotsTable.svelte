<script lang="ts">
  export interface SlotEvent {
    type: 'spin-result';
    playerId: string;
    reels: string[];
    payout: number;
    chips: number;
    bet?: number;
  }
  export interface Props {
    tableId: string;
    userId?: string | null;
    chips?: number;
    lastEvent?: SlotEvent | null;
    onSpin: (bet: number) => void;
    seatedPlayerName?: string | null;
  }

  let { tableId, userId = null, chips = 0, lastEvent = null, onSpin, seatedPlayerName = null }: Props = $props();

  let spinning = $state(false);
  let selectedBet = $state(25);
  let reels = $state(['🎰', '🎰', '🎰']);
  let resultText = $state('');
  let resultColor = $state('');
  let lastPlayerName = $state('');

  const BETS = [25, 50, 100];

  // React to incoming SSE events (both own and bot spins)
  $effect(() => {
    if (lastEvent && lastEvent.type === 'spin-result') {
      const isMe = lastEvent.playerId === userId;
      lastPlayerName = isMe ? 'You' : (seatedPlayerName ?? lastEvent.playerId);

      reels = lastEvent.reels;
      spinning = false;
      if (lastEvent.payout > 0) {
        resultText = `WIN! +$${lastEvent.payout}`;
        resultColor = 'text-neon-green glow-green';
      } else if (lastEvent.payout < 0) {
        resultText = `LOSS $${lastEvent.payout}`;
        resultColor = 'text-neon-pink';
      } else {
        resultText = 'PUSH';
        resultColor = 'text-text-secondary';
      }
    }
  });

  function spin() {
    if (!userId || spinning) return;
    spinning = true;
    reels = ['...', '...', '...'];
    resultText = '';
    onSpin(selectedBet);
  }
</script>

<div class="flex flex-col h-full items-center justify-center p-6 bg-casino-bg gap-6">
  <!-- Title + current player -->
  <div class="text-center">
    <h2 class="text-2xl font-bold tracking-widest text-neon-yellow glow-yellow uppercase">Slots</h2>
    {#if seatedPlayerName && seatedPlayerName !== 'You'}
      <p class="text-sm text-text-secondary mt-1">{seatedPlayerName} is playing</p>
    {/if}
  </div>

  <!-- Machine body -->
  <div class="bg-casino-surface border-2 border-casino-border rounded-2xl p-8 shadow-2xl w-full max-w-md">
    <!-- Reels display -->
    <div class="flex gap-3 justify-center mb-6">
      {#each reels as reel, i}
        <div class="w-24 h-24 bg-casino-card border-2 rounded-xl flex items-center justify-center text-5xl
                    {spinning ? 'border-neon-yellow animate-pulse' : 'border-casino-border'}
                    transition-all duration-300 shadow-inner">
          {reel}
        </div>
      {/each}
    </div>

    <!-- Result text -->
    <div class="h-10 text-center mb-4">
      {#if resultText}
        <span class="text-xl font-bold {resultColor}">{resultText}</span>
        {#if lastPlayerName && lastPlayerName !== 'You'}
          <div class="text-xs text-text-dim mt-0.5">by {lastPlayerName}</div>
        {/if}
      {/if}
    </div>

    <!-- Controls: only show bet selector + spin for seated players -->
    {#if userId}
      <div class="flex gap-2 justify-center mb-4">
        {#each BETS as bet}
          <button
            onclick={() => selectedBet = bet}
            class="px-4 py-2 rounded-lg text-sm font-medium transition-colors
              {selectedBet === bet
                ? 'bg-neon-blue/30 border border-neon-blue text-neon-blue'
                : 'bg-casino-card border border-casino-border text-text-secondary hover:text-text-primary'}"
          >
            ${bet}
          </button>
        {/each}
      </div>

      <button
        onclick={spin}
        disabled={spinning}
        class="w-full py-4 rounded-xl text-lg font-bold tracking-widest uppercase transition-all
               {spinning
                 ? 'bg-casino-border text-text-dim cursor-not-allowed'
                 : 'bg-neon-pink/20 border-2 border-neon-pink text-neon-pink hover:bg-neon-pink/40 glow-pink'}"
      >
        {spinning ? '⏳ Spinning...' : '🎰 SPIN'}
      </button>

      <div class="text-center mt-4">
        <div class="text-xs text-text-dim uppercase tracking-wider mb-1">Your Chips</div>
        <div class="text-2xl font-bold text-neon-yellow">${chips.toLocaleString()}</div>
      </div>
    {:else}
      <p class="text-center text-text-dim text-sm py-2">Watching — sit down to play</p>
    {/if}
  </div>
</div>
