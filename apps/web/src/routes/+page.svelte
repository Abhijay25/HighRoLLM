<script lang="ts">
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { userStore } from '$lib/stores/user.svelte.js';
  import { goto } from '$app/navigation';

  const GAME_ICONS: Record<string, string> = {
    poker: '🃏', blackjack: '♠️', roulette: '🎰', slots: '🎰', craps: '🎲', baccarat: '🎴',
  };

  let welcomeDismissed = $state(false);

  function joinTable(tableId: string) {
    casinoStore.activeTableId = tableId;
    goto(`/table/${tableId}`);
  }

  function handleSpectate() {
    welcomeDismissed = true;
  }

  function handlePlay() {
    userStore.showSetup = true;
  }
</script>

<div class="p-6 max-w-4xl mx-auto">
  <!-- Welcome header -->
  <div class="text-center mb-8">
    <h1 class="text-4xl font-bold tracking-widest mb-2">
      <span class="text-neon-pink glow-pink">HIGH</span><span class="text-neon-blue glow-blue">RO</span><span class="text-white">LLM</span>
    </h1>
    <p class="text-text-secondary text-sm">Where the bots never sleep and the chips never lie.</p>
  </div>

  <!-- Welcome section for unregistered users -->
  {#if !userStore.id && !welcomeDismissed}
    <div class="bg-gradient-to-r from-neon-blue/10 to-neon-pink/10 border border-neon-blue/30 rounded-lg p-8 mb-8 text-center">
      <h2 class="text-2xl font-bold text-text-primary mb-3">Welcome to HighRoLLM</h2>
      <p class="text-text-secondary mb-6">What would you like to do?</p>
      <div class="flex gap-4 justify-center flex-wrap">
        <button
          onclick={handleSpectate}
          class="px-6 py-3 rounded-lg font-semibold text-sm bg-casino-card border border-text-secondary text-text-primary
                 hover:border-neon-blue hover:text-neon-blue transition-all"
        >
          👀 Spectate
        </button>
        <button
          onclick={handlePlay}
          class="px-6 py-3 rounded-lg font-semibold text-sm bg-neon-blue/20 border border-neon-blue text-neon-blue
                 hover:bg-neon-blue/40 transition-colors"
        >
          💰 Play
        </button>
      </div>
    </div>
  {/if}

  <!-- Stats bar -->
  <div class="grid grid-cols-3 gap-4 mb-8">
    <div class="bg-casino-card border border-casino-border rounded-lg p-4 text-center">
      <div class="text-2xl font-bold text-neon-green glow-green">{casinoStore.botPlayers.length}</div>
      <div class="text-xs text-text-secondary mt-1">Bots Active</div>
    </div>
    <div class="bg-casino-card border border-casino-border rounded-lg p-4 text-center">
      <div class="text-2xl font-bold text-neon-yellow glow-yellow">
        ${casinoStore.totalMoneyInPlay.toLocaleString()}
      </div>
      <div class="text-xs text-text-secondary mt-1">Total in Play</div>
    </div>
    <div class="bg-casino-card border border-casino-border rounded-lg p-4 text-center">
      <div class="text-2xl font-bold text-neon-pink glow-pink">
        {casinoStore.rooms.reduce((n, r) => n + r.tables.length, 0)}
      </div>
      <div class="text-xs text-text-secondary mt-1">Active Tables</div>
    </div>
  </div>

  <!-- Rooms grid -->
  <h2 class="text-lg font-semibold text-text-secondary uppercase tracking-widest mb-4">Rooms</h2>

  {#if casinoStore.rooms.length === 0}
    <div class="bg-casino-card border border-casino-border rounded-lg p-8 text-center">
      {#if casinoStore.loading}
        <p class="text-text-secondary animate-pulse">Loading casino...</p>
      {:else}
        <p class="text-text-dim text-sm">The casino is being set up. Run the seed script to populate rooms and bots.</p>
        <code class="block mt-3 text-xs text-neon-blue bg-casino-surface px-3 py-2 rounded">pnpm seed</code>
      {/if}
    </div>
  {:else}
    <div class="space-y-4">
      {#each casinoStore.rooms as room (room.id)}
        <div class="bg-casino-card border border-casino-border rounded-lg overflow-hidden">
          <div class="px-4 py-3 border-b border-casino-border flex items-center gap-2">
            <span class="text-xl">{GAME_ICONS[room.gameType] ?? '🎮'}</span>
            <h3 class="font-semibold text-text-primary capitalize">{room.name}</h3>
            <span class="ml-auto text-xs text-text-dim">${room.minBet}-${room.maxBet} blinds</span>
          </div>
          <div class="p-4 flex gap-3 flex-wrap">
            {#each room.tables as table (table.id)}
              {@const seats = JSON.parse(table.seatPlayerIds ?? '[]') as string[]}
              <button
                onclick={() => joinTable(table.id)}
                class="group flex flex-col items-center gap-1 bg-casino-surface border border-casino-border rounded-lg px-4 py-3
                  hover:border-neon-blue transition-all"
              >
                <span class="text-sm font-medium text-text-primary group-hover:text-neon-blue transition-colors">
                  {table.label}
                </span>
                <div class="flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full
                    {table.status === 'active' || seats.length > 0 ? 'bg-neon-green' : 'bg-text-dim'}"></span>
                  <span class="text-xs text-text-secondary">
                    {seats.length}/{table.maxSeats} seated
                  </span>
                </div>
              </button>
            {:else}
              <p class="text-xs text-text-dim italic">No tables in this room</p>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
