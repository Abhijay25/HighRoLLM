<script lang="ts">
  import { page } from '$app/state';
  import { onMount, onDestroy } from 'svelte';
  import { chatStore } from '$lib/stores/chat.svelte.js';
  import { trpc } from '$lib/trpc.js';
  import { userStore } from '$lib/stores/user.svelte.js';
  import SlotsTable from '$lib/components/games/SlotsTable.svelte';
  import ChatLog from '$lib/components/layout/ChatLog.svelte';
  import { casinoStore } from '$lib/stores/casino.svelte.js';

  const tableId = $derived(page.params.tableId);

  let gameType = $state<string | null>(null);
  let tableStatus = $state<string>('waiting');
  let gameState = $state<Record<string, unknown> | null>(null);
  let validActions = $state<Array<{ type: string; amount?: number }>>([]);
  let isUserTurn = $state(false);
  let connected = $state(false);
  let userChips = $state(0);
  let lastSlotEvent = $state<Record<string, unknown> | null>(null);
  let seatedPlayerName = $state<string | null>(null);
  let dealProgress = $state('');

  // Timer state
  let countdownTarget = $state(0); // timestamp when game starts (0 = no countdown)
  let gameStartedAt = $state(0);   // timestamp when game began (0 = not started)
  let timerDisplay = $state('');
  let timerInterval: ReturnType<typeof setInterval> | null = null;

  function startTimerTick() {
    stopTimerTick();
    timerInterval = setInterval(() => {
      const now = Date.now();
      if (countdownTarget > 0 && countdownTarget > now) {
        const secs = Math.ceil((countdownTarget - now) / 1000);
        timerDisplay = `Starting in ${secs}s`;
      } else if (gameStartedAt > 0) {
        const elapsed = Math.floor((now - gameStartedAt) / 1000);
        const mins = Math.floor(elapsed / 60);
        const secs = elapsed % 60;
        timerDisplay = `${mins}:${secs.toString().padStart(2, '0')}`;
      } else {
        timerDisplay = '';
      }
    }, 500);
  }

  function stopTimerTick() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  // Sit-down state
  let isSeated = $state(false);
  let canJoin = $state(true);
  let joinError = $state('');

  let eventSource: EventSource | null = null;

  async function loadTableInfo(id: string) {
    const table = await trpc.casino.getTable.query({ tableId: id });
    gameType = table?.gameType ?? 'poker';
    tableStatus = table?.status ?? 'waiting';
    // If game is active, spectator shouldn't see "waiting for players"
    if (tableStatus === 'active') {
      // Fetch current game state so late-joining spectators see the live state
      const gs = await trpc.casino.getGameState.query({ tableId: id });
      if (gs) {
        gameState = gs.spectatorView as Record<string, unknown>;
        canJoin = gs.betweenRounds;
        if (gs.countdownEndsAt && gs.countdownEndsAt > Date.now()) {
          countdownTarget = gs.countdownEndsAt;
          startTimerTick();
        } else if (gs.startedAt) {
          gameStartedAt = gs.startedAt;
          startTimerTick();
        }
      } else {
        // Session no longer exists (loop crashed) — treat as waiting
        tableStatus = 'waiting';
      }
    }
    // Check if user is already seated + resolve seated player name for slots
    if (table?.seatPlayerIds) {
      const seats: string[] = JSON.parse(table.seatPlayerIds);
      if (userStore.id) isSeated = seats.includes(userStore.id);
      if (seats.length > 0) {
        const player = casinoStore.players.find((p) => p.id === seats[0]);
        seatedPlayerName = player?.name ?? seats[0];
      }
    }
  }

  async function sitDown() {
    if (!tableId) return;
    joinError = '';

    // If not registered, show setup and retry after registration
    if (!userStore.id) {
      userStore.showSetup = true;
      userStore.onSetupComplete = () => sitDown();
      return;
    }

    const result = await trpc.casino.joinTable.mutate({ tableId, playerId: userStore.id });
    if (result.ok) {
      isSeated = true;
    } else {
      joinError = result.error ?? 'Failed to join table';
    }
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
      case 'game-countdown':
        countdownTarget = event.startsAt as number;
        chatStore.add('system', 'Game starting soon...');
        startTimerTick();
        break;
      case 'game-start':
        countdownTarget = 0;
        gameStartedAt = (event.startedAt as number) || Date.now();
        chatStore.add('system', `${event.game ?? 'Game'} started`);
        dealProgress = '';
        canJoin = false;
        startTimerTick();
        break;
      case 'game-end':
        chatStore.add('system', 'Game ended');
        canJoin = true;
        gameState = null;
        gameStartedAt = 0;
        countdownTarget = 0;
        timerDisplay = '';
        stopTimerTick();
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
      case 'player-joined':
        if (event.playerId === userStore.id) isSeated = true;
        break;
      case 'player-left':
        if (event.playerId === userStore.id) isSeated = false;
        // Clear stale seated player name for slots
        if (seatedPlayerName && event.playerId !== userStore.id) {
          const player = casinoStore.players.find((p) => p.id === event.playerId);
          const leftName = player?.name ?? String(event.playerId);
          if (seatedPlayerName === leftName || seatedPlayerName === String(event.playerId)) {
            seatedPlayerName = null;
          }
        }
        break;
      case 'new-round':
        chatStore.add('system', '── New hand ──');
        dealProgress = '';
        isUserTurn = false; validActions = [];
        canJoin = false;
        break;
      case 'street': {
        const phase = String(event.phase).toUpperCase();
        const cards = event.communityCards as string[] | undefined;
        dealProgress = cards?.length ? `${phase} — ${cards.length} cards on table` : phase;
        if (event.state) gameState = event.state as Record<string, unknown>;
        break;
      }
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
        canJoin = true;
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
      chatStore.clear();
      loadTableInfo(tableId);
      connectSSE(tableId);
    }
  });

  onDestroy(() => { eventSource?.close(); stopTimerTick(); });
</script>

<div class="flex flex-col h-full">
  <!-- Header -->
  <div class="px-4 py-2 border-b border-casino-border flex items-center gap-3 bg-casino-surface shrink-0">
    <a href="/" class="text-text-dim hover:text-text-secondary transition-colors text-sm">← Lobby</a>
    <span class="text-text-dim">|</span>
    <span class="text-sm font-medium text-text-primary capitalize">{gameType ?? '...'}</span>
    <span class="text-neon-blue font-mono text-xs ml-1">{tableId}</span>
    {#if timerDisplay}
      <span class="font-mono text-xs {countdownTarget > 0 ? 'text-neon-yellow' : 'text-text-dim'}">{timerDisplay}</span>
    {/if}
    <div class="ml-auto flex items-center gap-3">
      {#if !isSeated}
        {#if joinError}
          <span class="text-xs text-neon-pink">{joinError}</span>
        {/if}
        {#if gameType === 'poker' && !canJoin}
          <button
            disabled
            class="px-3 py-1 rounded text-xs font-medium bg-casino-border text-text-dim cursor-not-allowed"
          >
            Join next hand
          </button>
        {:else}
          <button
            onclick={sitDown}
            class="px-3 py-1 rounded text-xs font-medium bg-neon-green/20 border border-neon-green text-neon-green
                   hover:bg-neon-green/40 transition-colors"
          >
            Sit Down
          </button>
        {/if}
      {/if}
      <div class="flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full {connected ? 'bg-neon-green' : 'bg-text-dim'}"></span>
        <span class="text-xs text-text-secondary">{connected ? 'Live' : 'Connecting...'}</span>
      </div>
    </div>
  </div>

  <!-- Game area -->
  <div class="flex-1 overflow-hidden">
    {#if gameType === 'slots'}
      <SlotsTable
        tableId={tableId!}
        userId={isSeated ? userStore.id ?? null : null}
        chips={userChips || userStore.chips}
        lastEvent={lastSlotEvent as import('$lib/components/games/SlotsTable.svelte').SlotEvent | null}
        onSpin={spinSlots}
        {seatedPlayerName}
      />
    {:else}
      <!-- Poker / other turn-based games -->
      <div class="flex flex-col h-full">
        <!-- Compact game state bar -->
        <div class="px-4 py-2 bg-casino-card/30 border-b border-casino-border/50 flex items-center gap-4 shrink-0">
          {#if gameState}
            <span class="text-xs font-semibold text-neon-green uppercase">{String(gameState.phase)}</span>
            <span class="text-xs text-text-secondary">
              Pot: ${(gameState.pots as Array<{amount:number}>)?.reduce((s,p) => s+p.amount, 0) ?? 0}
            </span>
            {#if dealProgress}
              <span class="text-xs text-text-dim">{dealProgress}</span>
            {/if}
          {:else if tableStatus === 'active'}
            <span class="text-xs text-neon-green italic">Game in progress — listening for events...</span>
          {:else}
            <span class="text-xs text-text-dim italic">Waiting for players to join...</span>
          {/if}
          {#if isUserTurn && validActions.length > 0}
            <div class="ml-auto flex items-center gap-2">
              <span class="text-xs text-neon-yellow font-semibold">Your turn:</span>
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
        </div>

        <!-- Primary: Game log / chat feed -->
        <div class="flex-1 overflow-hidden bg-casino-surface">
          <ChatLog />
        </div>
      </div>
    {/if}
  </div>
</div>
