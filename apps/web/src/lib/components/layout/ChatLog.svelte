<script lang="ts">
  import { chatStore, type ChatEventType } from '$lib/stores/chat.svelte.js';
  import { tick } from 'svelte';

  let scrollEl = $state<HTMLDivElement | null>(null);

  const EVENT_STYLES: Record<ChatEventType, string> = {
    system: 'text-text-secondary',
    'player-action': 'text-neon-blue',
    'bot-speech': 'text-neon-green',
    win: 'text-neon-yellow font-semibold',
    loss: 'text-neon-pink',
    'user-action': 'text-white font-medium',
  };

  // Auto-scroll on new events
  $effect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    chatStore.events.length;
    tick().then(() => {
      if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;
    });
  });
</script>

<div class="flex flex-col h-full">
  <div class="px-3 py-1.5 border-b border-casino-border flex items-center gap-2">
    <span class="text-xs font-semibold text-text-secondary uppercase tracking-wider">Game Log</span>
  </div>

  <div bind:this={scrollEl} class="flex-1 overflow-y-auto px-3 py-2 space-y-0.5 font-mono text-xs">
    {#each chatStore.events as event (event.id)}
      <div class="leading-relaxed {EVENT_STYLES[event.type]}">
        {#if event.playerName}
          <span class="opacity-70">[{event.playerName}]</span>{' '}
        {/if}
        {event.text}
      </div>
    {:else}
      <p class="text-text-dim italic mt-2 text-center">Waiting for the action to start...</p>
    {/each}
  </div>
</div>
