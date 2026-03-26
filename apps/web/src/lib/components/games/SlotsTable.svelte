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

  const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎'];
  const STOP_TIMES = [1000, 1600, 2200];

  let spinning = $state(false);
  let selectedBet = $state(25);
  let reels = $state(['🎰', '🎰', '🎰']);
  let reelStopped = $state([true, true, true]);
  let resultText = $state('');
  let resultColor = $state('');
  let lastPlayerName = $state('');

  let pendingResult: SlotEvent | null = null;
  let cycleInterval: ReturnType<typeof setInterval> | null = null;
  let stopTimers: ReturnType<typeof setTimeout>[] = [];

  const BETS = [25, 50, 100];

  function randomSymbol(): string {
    return SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]!;
  }

  function clearTimers() {
    if (cycleInterval !== null) {
      clearInterval(cycleInterval);
      cycleInterval = null;
    }
    for (const t of stopTimers) clearTimeout(t);
    stopTimers = [];
  }

  function stopReel(index: number, value: string) {
    reels = reels.map((r, i) => (i === index ? value : r));
    reelStopped = reelStopped.map((s, i) => (i === index ? true : s));
  }

  function checkAllStopped() {
    if (reelStopped.every(Boolean) && pendingResult) {
      clearTimers();
      const ev = pendingResult;
      pendingResult = null;
      spinning = false;
      if (ev.payout > 0) {
        resultText = `WIN! +$${ev.payout}`;
        resultColor = 'text-neon-green glow-green';
      } else if (ev.payout < 0) {
        resultText = `LOSS $${ev.payout}`;
        resultColor = 'text-neon-pink';
      } else {
        resultText = 'PUSH';
        resultColor = 'text-text-secondary';
      }
    }
  }

  $effect(() => {
    if (lastEvent && lastEvent.type === 'spin-result') {
      const isMe = lastEvent.playerId === userId;
      lastPlayerName = isMe ? 'You' : (seatedPlayerName ?? lastEvent.playerId);

      if (!spinning) {
        reels = lastEvent.reels;
        reelStopped = [true, true, true];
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
        return;
      }

      pendingResult = lastEvent;

      reelStopped.forEach((stopped, i) => {
        if (!stopped) {
          const elapsed = Date.now() - spinStart;
          const remaining = Math.max(0, STOP_TIMES[i]! - elapsed);
          const t = setTimeout(() => {
            stopReel(i, lastEvent.reels[i]!);
            checkAllStopped();
          }, remaining);
          stopTimers.push(t);
        }
      });
    }
  });

  let spinStart = 0;

  function spin() {
    if (!userId || spinning) return;
    spinning = true;
    pendingResult = null;
    resultText = '';
    reelStopped = [false, false, false];
    reels = [randomSymbol(), randomSymbol(), randomSymbol()];
    spinStart = Date.now();

    cycleInterval = setInterval(() => {
      reels = reels.map((r, i) => (reelStopped[i] ? r : randomSymbol()));
    }, 100);

    STOP_TIMES.forEach((delay, i) => {
      const t = setTimeout(() => {
        if (pendingResult) {
          stopReel(i, pendingResult.reels[i]!);
          checkAllStopped();
        }
      }, delay);
      stopTimers.push(t);
    });

    onSpin(selectedBet);
  }
</script>

<div class="flex flex-col h-full items-center justify-center p-6 bg-casino-bg gap-6">
  <div class="text-center">
    <h2 class="text-2xl font-bold tracking-widest text-neon-yellow glow-yellow uppercase">Slots</h2>
    {#if seatedPlayerName && seatedPlayerName !== 'You'}
      <p class="text-sm text-text-secondary mt-1">{seatedPlayerName} is playing</p>
    {/if}
  </div>

  <div class="bg-casino-surface border-2 border-casino-border rounded-2xl p-8 shadow-2xl w-full max-w-md">
    <div class="flex gap-3 justify-center mb-6">
      {#each reels as reel, i}
        <div class="w-24 h-24 bg-casino-card border-2 rounded-xl flex items-center justify-center text-5xl overflow-hidden
                    {!reelStopped[i] ? 'border-neon-yellow reel-spinning' : 'border-casino-border'}
                    transition-all duration-300 shadow-inner">
          {reel}
        </div>
      {/each}
    </div>

    <div class="h-10 text-center mb-4">
      {#if resultText}
        <span class="text-xl font-bold {resultColor}">{resultText}</span>
        {#if lastPlayerName && lastPlayerName !== 'You'}
          <div class="text-xs text-text-dim mt-0.5">by {lastPlayerName}</div>
        {/if}
      {/if}
    </div>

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

<style>
  @keyframes reel-spin {
    0%   { transform: translateY(0);     filter: blur(0px); }
    25%  { transform: translateY(-6px);  filter: blur(1.5px); }
    50%  { transform: translateY(0);     filter: blur(2px); }
    75%  { transform: translateY(6px);   filter: blur(1.5px); }
    100% { transform: translateY(0);     filter: blur(0px); }
  }

  :global(.reel-spinning) {
    animation: reel-spin 0.2s linear infinite;
  }
</style>
