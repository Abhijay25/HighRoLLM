<script lang="ts">
  import { page } from '$app/state';

  const tableId = $derived(page.params.tableId);
</script>

<div class="flex flex-col h-full items-center justify-center p-8">
  <div class="bg-casino-card border border-casino-border rounded-xl p-8 max-w-lg w-full text-center">
    <h2 class="text-xl font-bold text-text-primary mb-2">Table</h2>
    <p class="text-neon-blue font-mono text-sm mb-6">{tableId}</p>
    <p class="text-text-secondary text-sm">
      Poker table UI and game loop coming in Phase 2.
    </p>
    <div class="mt-6 flex items-center justify-center gap-2">
      <span class="w-2 h-2 rounded-full bg-neon-green animate-pulse"></span>
      <span class="text-xs text-text-secondary">SSE connected</span>
    </div>
  </div>
</div>
