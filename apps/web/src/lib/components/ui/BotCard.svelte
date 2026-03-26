<script lang="ts">
  import BotAvatar from './BotAvatar.svelte';
  import TraitBar from './TraitBar.svelte';
  import { trpc } from '$lib/trpc.js';

  interface Props {
    id: string; name: string; badge: string; mood: string;
    chips: number; cash: number; delta?: number;
    traitDaring: number; traitPatience: number; traitBluffing: number;
    backstory?: string;
    tableLabel?: string | null;
    onRemove?: (id: string) => void;
  }
  let { id, name, badge, mood, chips, cash, delta = 0, traitDaring, traitPatience, traitBluffing, backstory, tableLabel = null, onRemove }: Props = $props();

  const MOOD_EMOJI: Record<string, string> = {
    happy: '😄', excited: '🤩', neutral: '😐', frustrated: '😤',
    sad: '😞', cocky: '😏', nervous: '😰', focused: '🎯',
  };

  let expanded = $state(false);
  const total = $derived(chips + cash);

  let memories = $state<Array<{ summary: string; outcome: string; chipsWon: number }>>([]);
  let stats = $state<Array<{ gameType: string; handsPlayed: number; handsWon: number; totalChipsWon: number; totalChipsLost: number }>>([]);
  let loadingInfo = $state(false);

  async function loadBotInfo() {
    if (memories.length > 0) return;
    loadingInfo = true;
    try {
      const [mem, st] = await Promise.all([
        trpc.casino.botMemories.query({ botId: id, limit: 10 }),
        trpc.casino.botStatsQuery.query({ botId: id }),
      ]);
      memories = mem as typeof memories;
      stats = st as typeof stats;
    } catch { /* silent */ }
    finally { loadingInfo = false; }
  }

  function handleRemove(e: MouseEvent) {
    e.stopPropagation();
    onRemove?.(id);
  }
</script>

<div class="border-b border-casino-border/50 hover:bg-casino-card/40 transition-colors cursor-pointer"
     onclick={() => { expanded = !expanded; if (expanded) loadBotInfo(); }}>
  <div class="px-3 py-2.5 flex items-center gap-2">
    <BotAvatar {name} {badge} size="sm" />
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-1.5">
        <span class="text-sm font-medium text-text-primary truncate">{name}</span>
        <span class="text-xs text-text-dim">{MOOD_EMOJI[mood] ?? '😐'}</span>
      </div>
      <div class="text-xs flex items-center gap-1.5">
        <span class="text-text-secondary">${total.toLocaleString()}</span>
        {#if delta !== 0}
          <span class="font-medium {delta > 0 ? 'text-neon-green' : 'text-neon-pink'}">
            {delta > 0 ? '+' : ''}${Math.abs(delta).toLocaleString()}
          </span>
        {/if}
      </div>
      {#if tableLabel}
        <div class="text-xs text-text-dim capitalize">{tableLabel}</div>
      {/if}
    </div>
    <span class="text-xs text-text-dim capitalize px-1.5 py-0.5 rounded bg-casino-border/50">{badge}</span>
    {#if onRemove}
      <button
        onclick={handleRemove}
        class="text-text-dim hover:text-neon-pink transition-colors text-lg leading-none"
        title="Remove player"
      >
        ×
      </button>
    {/if}
  </div>

  {#if expanded}
    <div class="px-3 pb-3 space-y-1.5">
      {#if backstory}
        <p class="text-xs text-text-secondary italic leading-relaxed">{backstory}</p>
      {/if}
      <TraitBar label="Daring" value={traitDaring} color="pink" />
      <TraitBar label="Patience" value={traitPatience} color="blue" />
      <TraitBar label="Bluffing" value={traitBluffing} color="green" />

      <!-- Information Bank -->
      <div class="mt-2">
        <div class="text-xs font-semibold text-text-dim uppercase tracking-wider mb-1">Memory Bank</div>
        {#if loadingInfo}
          <p class="text-xs text-text-dim italic">Loading...</p>
        {:else if memories.length > 0}
          <div class="max-h-40 overflow-y-auto space-y-1 pr-1">
            {#each memories as mem}
              <div class="text-xs px-2 py-1 rounded bg-casino-bg/50 {mem.outcome === 'win' ? 'border-l-2 border-neon-green' : mem.outcome === 'loss' ? 'border-l-2 border-neon-pink' : 'border-l-2 border-casino-border'}">
                <span class="text-text-secondary">{mem.summary}</span>
                <span class="text-text-dim ml-1">({mem.chipsWon >= 0 ? '+' : ''}{mem.chipsWon})</span>
              </div>
            {/each}
          </div>
        {:else}
          <p class="text-xs text-text-dim italic">No memories yet — this bot hasn't played any hands.</p>
        {/if}
      </div>

      {#if stats.length > 0}
        <div class="mt-2">
          <div class="text-xs font-semibold text-text-dim uppercase tracking-wider mb-1">Stats</div>
          <div class="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
            {#each stats as s}
              <span class="text-text-secondary capitalize">{s.gameType}</span>
              <span class="text-text-primary">{s.handsWon}/{s.handsPlayed} won · +${s.totalChipsWon.toLocaleString()}</span>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
