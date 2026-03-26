<script lang="ts">
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { userStore } from '$lib/stores/user.svelte.js';

  const MOOD_EMOJI: Record<string, string> = {
    happy: '😄', excited: '🤩', neutral: '😐',
    frustrated: '😤', sad: '😞', cocky: '😏',
    nervous: '😰', focused: '🎯',
  };

  const TRAIT_LABELS: Record<string, string> = {
    traitDaring: 'Daring', traitPatience: 'Patience', traitBluffing: 'Bluff',
  };

  function fmtCash(n: number): string {
    return '$' + n.toLocaleString();
  }
</script>

<div class="flex flex-col h-full">
  <!-- Header -->
  <div class="px-3 py-3 border-b border-casino-border">
    <div class="text-xs text-text-dim uppercase tracking-wider mb-1">Total in Play</div>
    <div class="text-2xl font-bold text-neon-yellow glow-yellow">
      {fmtCash(casinoStore.totalMoneyInPlay)}
    </div>
  </div>

  <!-- Players list -->
  <div class="flex-1 overflow-y-auto">
    <div class="px-3 py-2 text-xs font-semibold text-text-dim uppercase tracking-wider border-b border-casino-border">
      Players
    </div>

    {#each casinoStore.players as player (player.id)}
      <div class="px-3 py-2.5 border-b border-casino-border/50 hover:bg-casino-card/40 transition-colors cursor-pointer">
        <div class="flex items-center gap-2 mb-1">
          <!-- Avatar placeholder -->
          <div class="w-6 h-6 rounded-full bg-casino-border flex items-center justify-center text-xs font-bold
            {player.isBot ? 'text-neon-green' : 'text-neon-blue'}">
            {player.name[0]}
          </div>
          <span class="text-sm font-medium text-text-primary flex-1 truncate">{player.name}</span>
          {#if player.isBot}
            <span class="text-neon-green text-xs opacity-70">bot</span>
          {/if}
        </div>
        <div class="text-xs text-text-secondary">
          {fmtCash(player.cash + player.chips)}
        </div>
      </div>
    {:else}
      <p class="px-3 py-3 text-xs text-text-dim italic">No players yet</p>
    {/each}
  </div>

  <!-- User info -->
  <div class="border-t border-casino-border px-3 py-3 bg-casino-card/30">
    <div class="text-xs text-text-dim uppercase tracking-wider mb-2">You</div>
    <div class="space-y-1">
      <div class="flex justify-between text-sm">
        <span class="text-text-secondary">Cash</span>
        <span class="text-neon-yellow font-medium">{fmtCash(userStore.cash)}</span>
      </div>
      <div class="flex justify-between text-sm">
        <span class="text-text-secondary">Chips</span>
        <span class="text-text-primary">{fmtCash(userStore.chips)}</span>
      </div>
      <div class="flex justify-between text-sm">
        <span class="text-text-secondary">Total</span>
        <span class="text-white font-semibold">{fmtCash(userStore.totalAssets)}</span>
      </div>
    </div>
  </div>
</div>
