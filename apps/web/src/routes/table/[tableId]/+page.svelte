<script lang="ts">
  import { page } from '$app/state';
  import { onMount, onDestroy } from 'svelte';
  import { chatStore } from '$lib/stores/chat.svelte.js';
  import { trpc } from '$lib/trpc.js';
  import { userStore } from '$lib/stores/user.svelte.js';
  import SlotsTable from '$lib/components/games/SlotsTable.svelte';

  const tableId = $derived(page.params.tableId);

  let gameType = $state<string | null>(null);
  let gameState = $state<Record<string, unknown> | null>(null);
  let validActions = $state<Array<{ type: string; amount?: number }>>([]);
  let isUserTurn = $state(false);
  let connected = $state(false);
  let userChips = $state(0);
  let lastSlotEvent = $state<Record<string, unknown> | null>(null);

  let eventSource: EventSource | null = null;

  async function loadTableInfo(id: string) {
    const table = await trpc.casino.getTable.query({ tableId: id });
    gameType = table?.gameType ?? 'poker';
  }

  function connectSSE(id: string) {
    eventSource?.close();
    eventSource = new EventSource(`/api/sse/${id}`);
    eventSource.onopen = () => { connected = true; };
    eventSource.onerror = () => { connected = false; };
    eventSource.onmessage = (e) => {
      try { handleEvent(JSON.parse(e.data) as Record<string, unknown>); } catch { /* ignore */ }
    };
  }

  function handleEvent(event: Record<string, unknown>) {
    const type = event.type as string;
    switch (type) {
      case 'game-start':
        chatStore.add('system', `🎮 ${event.game ?? 'Game'} started`);
        break;
      case 'spin-result': {
        lastSlotEvent = event;
        const reels = (event.reels as string[]).join(' ');
        const payout = event.payout as number;
        const isMe = event.playerId === userStore.id;
        if (isMe) {
          userChips = event.chips as number;
          chatStore.add(payout > 0 ? 'win' : 'loss',
            `${reels} — ${payout > 0 ? `+$${payout}` : `$${payout}`}`,
            'You');
        } else {
          chatStore.add(payout > 0 ? 'win' : 'player-action',
            `${reels} — ${payout > 0 ? `+$${payout}` : `$${payout}`}`,
            String(event.playerId));
        }
        break;
      }
      case 'new-round':
        chatStore.add('system', '── New hand ──');
        isUserTurn = false; validActions = [];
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
        const amt = a.amount ? ` $${a.amount}` : '';
        chatStore.add('player-action', `${a.type}${amt}`, String(event.playerName ?? event.playerId));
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
      case 'round-result':
        for (const w of (event.winners as Array<{ playerId: string; potAmount: number; hand?: { rank: string } }>) ?? []) {
          chatStore.add('win', `${w.playerId} wins $${w.potAmount}${w.hand ? ` with ${w.hand.rank}` : ''}!`);
        }
        isUserTurn = false; validActions = [];
        break;
    }
  }

  async function submitPokerAction(action: { type: string; amount?: number }) {
    if (!userStore.id || !tableId) return;
    isUserTurn = false; validActions = [];
    await trpc.casino.playerAction.mutate({
      tableId,
      playerId: userStore.id,
      action: action as Parameters<typeof trpc.casino.playerAction.mutate>[0]['action'],
    });
  }

  async function spinSlots(bet: number) {
    if (!userStore.id || !tableId) return;
    await trpc.casino.spinSlots.mutate({ tableId, playerId: userStore.id, bet });
  }

  $effect(() => {
    if (tableId) {
      loadTableInfo(tableId);
      connectSSE(tableId);
    }
  });

  onDestroy(() => { eventSource?.close(); });
</script>

<div class="flex flex-col h-full">
  <!-- Header -->
  <div class="px-4 py-2 border-b border-casino-border flex items-center gap-3 bg-casino-surface shrink-0">
    <a href="/" class="text-text-dim hover:text-text-secondary transition-colors text-sm">← Lobby</a>
    <span class="text-text-dim">|</span>
    <span class="text-sm font-medium text-text-primary capitalize">{gameType ?? '...'}</span>
    <span class="text-neon-blue font-mono text-xs ml-1">{tableId}</span>
    <div class="ml-auto flex items-center gap-1.5">
      <span class="w-2 h-2 rounded-full {connected ? 'bg-neon-green' : 'bg-text-dim'}"></span>
      <span class="text-xs text-text-secondary">{connected ? 'Live' : 'Connecting...'}</span>
    </div>
  </div>

  <!-- Game area -->
  <div class="flex-1 overflow-hidden">
    {#if gameType === 'slots'}
      <SlotsTable
        tableId={tableId!}
        userId={userStore.id ?? null}
        chips={userChips || userStore.chips}
        lastEvent={lastSlotEvent as import('$lib/components/games/SlotsTable.svelte').SlotEvent | null}
        onSpin={spinSlots}
      />
    {:else}
      <!-- Poker / other turn-based games -->
      <div class="flex flex-col h-full items-center justify-center p-6">
        <div class="bg-casino-card border border-casino-border rounded-xl p-6 max-w-lg w-full">
          {#if gameState}
            <div class="text-sm font-semibold text-neon-green mb-3 capitalize">
              Phase: {String(gameState.phase)}
            </div>
            <div class="text-xs text-text-secondary mb-2">
              Pot: ${(gameState.pots as Array<{amount:number}>)?.reduce((s,p) => s+p.amount, 0) ?? 0}
            </div>
            {#if isUserTurn && validActions.length > 0}
              <div class="mt-4 flex gap-2 flex-wrap">
                <span class="text-xs text-neon-yellow font-semibold mr-2">Your turn:</span>
                {#each validActions as action}
                  <button
                    onclick={() => submitPokerAction(action)}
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
          {:else}
            <div class="text-center">
              <div class="text-4xl mb-4">🃏</div>
              <p class="text-text-secondary text-sm">Waiting for players to join...</p>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</div>
