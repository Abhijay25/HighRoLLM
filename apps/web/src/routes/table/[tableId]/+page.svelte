<script lang="ts">
  import { page } from '$app/state';
  import { onMount, onDestroy } from 'svelte';
  import { chatStore } from '$lib/stores/chat.svelte.js';
  import { trpc } from '$lib/trpc.js';
  import { userStore } from '$lib/stores/user.svelte.js';

  const tableId = $derived(page.params.tableId);

  // Game state received via SSE
  let gameState = $state<Record<string, unknown> | null>(null);
  let validActions = $state<Array<{ type: string; amount?: number }>>([]);
  let isUserTurn = $state(false);
  let connected = $state(false);

  let eventSource: EventSource | null = null;

  function connectSSE(id: string) {
    eventSource?.close();
    eventSource = new EventSource(`/api/sse/${id}`);
    eventSource.onopen = () => { connected = true; };
    eventSource.onerror = () => { connected = false; };
    eventSource.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data) as Record<string, unknown>;
        handleEvent(event);
      } catch { /* ignore parse errors */ }
    };
  }

  function handleEvent(event: Record<string, unknown>) {
    const type = event.type as string;

    switch (type) {
      case 'game-start':
        chatStore.add('system', `🃏 Game started — ${event.playerCount} players`);
        break;
      case 'new-round':
        chatStore.add('system', '── New hand ──');
        isUserTurn = false;
        validActions = [];
        break;
      case 'street':
        chatStore.add('system', `${String(event.phase).toUpperCase()} dealt`);
        if (event.state) gameState = event.state as Record<string, unknown>;
        break;
      case 'thinking':
        chatStore.add('system', `${event.playerId} is thinking...`);
        break;
      case 'action': {
        const a = event.action as { type: string; amount?: number };
        const name = String(event.playerName ?? event.playerId);
        const amt = a.amount ? ` $${a.amount}` : '';
        chatStore.add('player-action', `${a.type}${amt}`, name);
        if (event.state) gameState = event.state as Record<string, unknown>;
        break;
      }
      case 'chat':
        chatStore.add('bot-speech', String(event.text), String(event.playerId));
        break;
      case 'your-turn':
        isUserTurn = true;
        validActions = (event.validActions as Array<{ type: string; amount?: number }>) ?? [];
        if (event.state) gameState = event.state as Record<string, unknown>;
        chatStore.add('system', '⚡ Your turn!');
        break;
      case 'round-result': {
        const winners = event.winners as Array<{ playerId: string; potAmount: number; hand?: { rank: string } }>;
        for (const w of winners) {
          chatStore.add('win', `${w.playerId} wins $${w.potAmount}${w.hand ? ` with ${w.hand.rank}` : ''}!`);
        }
        isUserTurn = false;
        validActions = [];
        break;
      }
      case 'game-end':
        chatStore.add('system', 'Game ended.');
        gameState = null;
        break;
    }
  }

  async function submitAction(action: { type: string; amount?: number }) {
    if (!userStore.id || !tableId) return;
    isUserTurn = false;
    validActions = [];
    await trpc.casino.playerAction.mutate({
      tableId,
      playerId: userStore.id,
      action: action as Parameters<typeof trpc.casino.playerAction.mutate>[0]['action'],
    });
  }

  $effect(() => {
    if (tableId) connectSSE(tableId);
  });

  onDestroy(() => {
    eventSource?.close();
  });
</script>

<div class="flex flex-col h-full">
  <!-- Table header -->
  <div class="px-4 py-2 border-b border-casino-border flex items-center gap-3 bg-casino-surface shrink-0">
    <a href="/" class="text-text-dim hover:text-text-secondary transition-colors text-sm">← Lobby</a>
    <span class="text-text-dim">|</span>
    <span class="text-sm font-medium text-text-primary">Table: <span class="text-neon-blue font-mono text-xs">{tableId}</span></span>
    <div class="ml-auto flex items-center gap-1.5">
      <span class="w-2 h-2 rounded-full {connected ? 'bg-neon-green' : 'bg-text-dim'}"></span>
      <span class="text-xs text-text-secondary">{connected ? 'Live' : 'Connecting...'}</span>
    </div>
  </div>

  <!-- Game area -->
  <div class="flex-1 overflow-hidden">
    {#if gameState}
      <!-- Dynamic import placeholder — PokerTable component rendered once available -->
      <div class="flex flex-col h-full items-center justify-center p-6">
        <div class="bg-casino-card border border-casino-border rounded-xl p-6 max-w-lg w-full">
          <div class="text-sm font-semibold text-neon-green mb-3">
            Phase: <span class="capitalize">{String(gameState.phase)}</span>
          </div>
          <div class="text-xs text-text-secondary mb-2">
            Pot: ${ (gameState.pots as Array<{amount:number}>)?.reduce((s,p) => s+p.amount, 0) ?? 0 }
          </div>
          {#if isUserTurn && validActions.length > 0}
            <div class="mt-4 flex gap-2 flex-wrap">
              <span class="text-xs text-neon-yellow font-semibold mr-2">Your turn:</span>
              {#each validActions as action}
                <button
                  onclick={() => submitAction(action)}
                  class="px-3 py-1 rounded text-xs font-medium transition-colors
                    {action.type === 'fold' ? 'bg-neon-pink/20 border border-neon-pink text-neon-pink' :
                     action.type === 'check' ? 'bg-casino-border text-text-primary' :
                     'bg-neon-blue/20 border border-neon-blue text-neon-blue'}"
                >
                  {action.type}{action.amount ? ` $${action.amount}` : ''}
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </div>
    {:else}
      <div class="flex flex-col h-full items-center justify-center p-8 text-center">
        <div class="text-4xl mb-4">🃏</div>
        <p class="text-text-secondary text-sm mb-4">Waiting for players to join...</p>
        {#if !userStore.id}
          <p class="text-text-dim text-xs">Set your player name to join the game.</p>
        {/if}
      </div>
    {/if}
  </div>
</div>
