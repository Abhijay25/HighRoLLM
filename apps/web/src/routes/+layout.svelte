<script lang="ts">
  import '../app.css';
  import Sidebar from '$lib/components/layout/Sidebar.svelte';
  import ChatLog from '$lib/components/layout/ChatLog.svelte';
  import InfoPanel from '$lib/components/layout/InfoPanel.svelte';
  import UserSetup from '$lib/components/layout/UserSetup.svelte';
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { page } from '$app/state';
  import { onMount } from 'svelte';

  let { children } = $props();

  // On table pages, ChatLog is embedded in the page itself as the primary content
  const isTablePage = $derived(page.route.id?.startsWith('/table/') ?? false);

  onMount(() => {
    casinoStore.loadAll();
  });
</script>

<UserSetup />

<div class="flex h-screen w-screen overflow-hidden bg-casino-bg">
  <!-- Left: Sidebar -->
  <aside class="w-56 shrink-0 flex flex-col border-r border-casino-border bg-casino-surface overflow-y-auto">
    <Sidebar />
  </aside>

  <!-- Center: Main content (+ Chat Log when not on a table page) -->
  <div class="flex flex-col flex-1 min-w-0 overflow-hidden">
    <main class="{isTablePage ? 'flex-1 overflow-hidden' : 'flex-1 overflow-y-auto'}">
      {@render children()}
    </main>

    {#if !isTablePage}
      <!-- Chat Log (bottom ~30% of center, lobby/other pages only) -->
      <div class="h-64 shrink-0 border-t border-casino-border bg-casino-surface overflow-hidden flex flex-col">
        <ChatLog />
      </div>
    {/if}
  </div>

  <!-- Right: Info Panel -->
  <aside class="w-64 shrink-0 flex flex-col border-l border-casino-border bg-casino-surface overflow-y-auto">
    <InfoPanel />
  </aside>
</div>
