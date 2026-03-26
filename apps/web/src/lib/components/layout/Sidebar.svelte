<script lang="ts">
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { userStore } from '$lib/stores/user.svelte.js';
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
</script>

<div class="flex flex-col h-full">
  <!-- Logo -->
  <div class="px-4 py-4 border-b border-casino-border">
    <h1 class="text-xl font-bold tracking-widest glow-pink text-neon-pink uppercase">
      High<span class="text-neon-blue glow-blue">Ro</span>LLM
    </h1>
    <p class="text-xs text-text-secondary mt-0.5">AI Casino Simulator</p>
  </div>

  <!-- Rooms -->
  <nav class="flex-1 py-3 px-2 space-y-1">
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
              <button
                onclick={() => goToTable(table.id)}
                class="w-full flex items-center gap-2 px-2 py-1 rounded text-xs transition-colors
                  {casinoStore.activeTableId === table.id
                    ? 'text-neon-blue glow-blue bg-casino-card'
                    : 'text-text-secondary hover:text-text-primary hover:bg-casino-card'}"
              >
                <span class="w-1.5 h-1.5 rounded-full
                  {table.status === 'active' ? 'bg-neon-green' : 'bg-text-dim'}"></span>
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
