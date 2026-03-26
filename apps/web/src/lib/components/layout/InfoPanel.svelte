<script lang="ts">
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { userStore } from '$lib/stores/user.svelte.js';
  import BotCard from '$lib/components/ui/BotCard.svelte';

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
  <div class="shrink-0 px-3 py-2 text-xs font-semibold text-text-dim uppercase tracking-wider border-b border-casino-border">
    Players ({casinoStore.players.length})
  </div>

  <div class="flex-1 overflow-y-auto">
    {#each casinoStore.players as player (player.id)}
      {@const tableInfo = casinoStore.getPlayerTable(player.id)}
      {@const delta = casinoStore.balanceDeltas.get(player.id) ?? 0}
      {#if player.isBot}
        {@const profile = casinoStore.getBotProfile(player.id)}
        <BotCard
          id={player.id}
          name={player.name}
          badge={profile?.personalityBadge ?? 'neutral'}
          mood={profile?.mood ?? 'neutral'}
          chips={player.chips}
          cash={player.cash}
          {delta}
          traitDaring={profile?.traitDaring ?? 0.5}
          traitPatience={profile?.traitPatience ?? 0.5}
          traitBluffing={profile?.traitBluffing ?? 0.5}
          backstory={profile?.backstory}
          tableLabel={tableInfo ? `${tableInfo.gameType} · ${tableInfo.label}` : null}
        />
      {:else}
        <!-- Human player -->
        <div class="px-3 py-2.5 border-b border-casino-border/50">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded-full bg-neon-blue/20 border border-neon-blue flex items-center justify-center text-xs font-bold text-neon-blue">
              {player.name[0]}
            </div>
            <span class="text-sm font-medium text-text-primary">{player.name}</span>
            <span class="text-xs text-neon-blue ml-auto">human</span>
          </div>
          <div class="text-xs mt-0.5 ml-8 flex items-center gap-2">
            <span class="text-text-secondary">{fmtCash(player.cash + player.chips)}</span>
            {#if delta !== 0}
              <span class="font-medium {delta > 0 ? 'text-neon-green' : 'text-neon-pink'}">
                {delta > 0 ? '+' : ''}{fmtCash(delta)}
              </span>
            {/if}
          </div>
          {#if tableInfo}
            <div class="text-xs text-text-dim mt-0.5 ml-8 capitalize">{tableInfo.gameType} · {tableInfo.label}</div>
          {/if}
        </div>
      {/if}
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
