<script lang="ts">
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { userStore } from '$lib/stores/user.svelte.js';
  import { trpc } from '$lib/trpc.js';
  import { goto } from '$app/navigation';
  import SettingsModal from './SettingsModal.svelte';

  const GAME_ICONS: Record<string, string> = {
    poker: '🃏',
    blackjack: '♠️',
    roulette: '🎰',
    slots: '🎰',
    craps: '🎲',
    baccarat: '🎴',
  };

  let expandedRooms = $state<Set<string>>(new Set());
  let settingsOpen = $state(false);
  let houseExpanded = $state(true);
  let exchangeAmount = $state<number | null>(null);
  let exchangeError = $state<string | null>(null);
  let exchangeLoading = $state(false);

  function toggleRoom(id: string) {
    const next = new Set(expandedRooms);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    expandedRooms = next;
  }

  function goToTable(tableId: string) {
    casinoStore.activeTableId = tableId;
    goto(`/table/${tableId}`);
  }

  function handlePlayClick() {
    userStore.showSetup = true;
  }

  function setQuickAmount(amount: number | 'all', mode: 'cash' | 'chips') {
    if (amount === 'all') {
      exchangeAmount = mode === 'cash' ? userStore.cash : userStore.chips;
    } else {
      exchangeAmount = amount;
    }
  }

  async function doExchange(direction: 'cashToChips' | 'chipsToCash') {
    if (!userStore.id || !exchangeAmount || exchangeAmount <= 0) return;
    exchangeError = null;
    exchangeLoading = true;
    try {
      if (direction === 'cashToChips') {
        await trpc.casino.cashToChips.mutate({ playerId: userStore.id, amount: exchangeAmount });
      } else {
        await trpc.casino.chipsToCash.mutate({ playerId: userStore.id, amount: exchangeAmount });
      }
      await userStore.refreshFromServer();
      await casinoStore.loadPlayers();
      exchangeAmount = null;
    } catch (e: unknown) {
      exchangeError = e instanceof Error ? e.message : 'Exchange failed';
    } finally {
      exchangeLoading = false;
    }
  }
</script>

<div class="flex flex-col h-full">
  <!-- Logo -->
  <div class="px-4 py-4 border-b border-casino-border">
    <h1 class="text-xl font-bold tracking-widest glow-pink text-neon-pink uppercase">
      High<span class="text-neon-blue glow-blue">Ro</span>LLM
    </h1>
    <p class="text-xs text-text-secondary mt-0.5">AI Casino Simulator</p>
  </div>

  <nav class="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
    <!-- House / Cashier -->
    <div class="mb-2">
      <button
        onclick={() => (houseExpanded = !houseExpanded)}
        class="w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-text-primary hover:bg-casino-card transition-colors"
      >
        <span>🏦</span>
        <span class="flex-1 text-left font-semibold">House</span>
        <span class="text-text-dim text-xs">{houseExpanded ? '▾' : '▸'}</span>
      </button>

      {#if houseExpanded}
        <div class="mx-1 mt-1 mb-2 rounded-lg bg-casino-surface border border-casino-border p-3 space-y-3">
          {#if userStore.id}
            <!-- Balances -->
            <div class="flex justify-between text-xs font-mono">
              <span class="text-neon-yellow font-semibold">💵 ${userStore.cash.toLocaleString()}</span>
              <span class="text-neon-blue font-semibold">🪙 {userStore.chips.toLocaleString()}</span>
            </div>

            <!-- Amount input -->
            <input
              type="number"
              min="1"
              placeholder="Amount"
              bind:value={exchangeAmount}
              class="w-full bg-casino-card border border-casino-border rounded px-2 py-1 text-xs text-text-primary
                     placeholder:text-text-dim focus:outline-none focus:border-neon-blue"
            />

            <!-- Quick amounts -->
            <div class="grid grid-cols-4 gap-1">
              {#each [100, 500, 1000] as amt}
                <button
                  onclick={() => (exchangeAmount = amt)}
                  class="text-xs py-1 rounded bg-casino-card border border-casino-border text-text-secondary
                         hover:border-neon-blue hover:text-neon-blue transition-colors"
                >
                  ${amt >= 1000 ? amt / 1000 + 'k' : amt}
                </button>
              {/each}
              <button
                onclick={() => setQuickAmount('all', 'cash')}
                class="text-xs py-1 rounded bg-casino-card border border-casino-border text-text-secondary
                       hover:border-neon-yellow hover:text-neon-yellow transition-colors"
              >
                All
              </button>
            </div>

            <!-- Action buttons -->
            <div class="grid grid-cols-2 gap-1.5">
              <button
                onclick={() => doExchange('cashToChips')}
                disabled={exchangeLoading || !exchangeAmount}
                class="py-1.5 rounded text-xs font-semibold border transition-colors
                       border-neon-yellow text-neon-yellow bg-neon-yellow/10
                       hover:bg-neon-yellow/25 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cash → Chips
              </button>
              <button
                onclick={() => doExchange('chipsToCash')}
                disabled={exchangeLoading || !exchangeAmount}
                class="py-1.5 rounded text-xs font-semibold border transition-colors
                       border-neon-blue text-neon-blue bg-neon-blue/10
                       hover:bg-neon-blue/25 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Chips → Cash
              </button>
            </div>

            {#if exchangeError}
              <p class="text-xs text-red-400">{exchangeError}</p>
            {/if}
          {:else}
            <p class="text-xs text-text-dim italic text-center py-1">Register to exchange</p>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Rooms -->
    <p class="px-2 text-xs font-semibold text-text-dim uppercase tracking-wider mb-2">Rooms</p>

    {#each casinoStore.rooms as room (room.id)}
      <div>
        <button
          onclick={() => toggleRoom(room.id)}
          class="w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-text-primary hover:bg-casino-card transition-colors"
        >
          <span>{GAME_ICONS[room.gameType] ?? '🎮'}</span>
          <span class="flex-1 text-left capitalize">{room.gameType}</span>
          <span class="text-text-dim text-xs">{expandedRooms.has(room.id) ? '▾' : '▸'}</span>
        </button>

        {#if expandedRooms.has(room.id)}
          <div class="ml-4 mt-0.5 space-y-0.5">
            {#each room.tables as table (table.id)}
              {@const sidebarSeats = JSON.parse(table.seatPlayerIds ?? '[]') as string[]}
              <button
                onclick={() => goToTable(table.id)}
                class="w-full flex items-center gap-2 px-2 py-1 rounded text-xs transition-colors
                  {casinoStore.activeTableId === table.id
                    ? 'text-neon-blue glow-blue bg-casino-card'
                    : 'text-text-secondary hover:text-text-primary hover:bg-casino-card'}"
              >
                <span class="w-1.5 h-1.5 rounded-full
                  {table.status === 'active' || sidebarSeats.length > 0 ? 'bg-neon-green' : 'bg-text-dim'}"></span>
                {table.label}
              </button>
            {:else}
              <p class="px-2 text-xs text-text-dim italic">No tables</p>
            {/each}
          </div>
        {/if}
      </div>
    {:else}
      {#if casinoStore.loading}
        <p class="px-2 text-xs text-text-dim">Loading...</p>
      {:else}
        <p class="px-2 text-xs text-text-dim italic">No rooms yet</p>
      {/if}
    {/each}
  </nav>

  <!-- Footer -->
  <div class="border-t border-casino-border px-3 py-3 space-y-2">
    {#if !userStore.id}
      <button
        onclick={handlePlayClick}
        class="w-full py-2 rounded-lg font-semibold text-sm bg-neon-blue/20 border border-neon-blue text-neon-blue
               hover:bg-neon-blue/40 transition-colors"
      >
        💰 Add Cash & Play
      </button>
    {/if}

    <div class="flex items-center justify-between text-xs text-text-secondary">
      <span>🤖 {casinoStore.botPlayers.length} bots</span>
      <button
        onclick={() => (userStore.soundEnabled = !userStore.soundEnabled)}
        class="hover:text-text-primary transition-colors"
        title="Toggle sound"
      >
        {userStore.soundEnabled ? '🔊' : '🔇'}
      </button>
    </div>
    <button
      onclick={() => (settingsOpen = true)}
      class="w-full text-xs text-text-secondary hover:text-text-primary transition-colors text-left"
    >
      ⚙ Settings
    </button>
  </div>
</div>

<SettingsModal open={settingsOpen} onClose={() => (settingsOpen = false)} />
