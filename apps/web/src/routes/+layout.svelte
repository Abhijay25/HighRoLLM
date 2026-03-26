<script lang="ts">
  import '../app.css';
  import Sidebar from '$lib/components/layout/Sidebar.svelte';
  import InfoPanel from '$lib/components/layout/InfoPanel.svelte';
  import UserSetup from '$lib/components/layout/UserSetup.svelte';
  import { casinoStore } from '$lib/stores/casino.svelte.js';
  import { onMount } from 'svelte';

  let { children } = $props();

  onMount(() => {
    casinoStore.loadAll();
    casinoStore.startPolling(5000);
    return () => casinoStore.stopPolling();
  });
</script>

<UserSetup />

<div class="flex h-screen w-screen overflow-hidden bg-casino-bg">
  <!-- Left: Sidebar -->
  <aside class="w-56 shrink-0 flex flex-col border-r border-casino-border bg-casino-surface overflow-y-auto">
    <Sidebar />
  </aside>

  <!-- Center: Main content -->
  <div class="flex flex-col flex-1 min-w-0 overflow-hidden">
    <main class="flex-1 overflow-y-auto">
      {@render children()}
    </main>
  </div>

  <!-- Right: Info Panel -->
  <aside class="w-64 shrink-0 flex flex-col border-l border-casino-border bg-casino-surface overflow-y-auto">
    <InfoPanel />
  </aside>
</div>
