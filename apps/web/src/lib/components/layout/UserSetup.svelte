<script lang="ts">
  import { userStore } from '$lib/stores/user.svelte.js';
  import { trpc } from '$lib/trpc.js';

  let name = $state('');
  let loading = $state(false);
  let error = $state('');
  let { promptText = 'Enter the casino. The AIs are waiting.' }: { promptText?: string } = $props();

  const show = $derived(!userStore.id && userStore.showSetup);

  async function createPlayer() {
    if (!name.trim()) { error = 'Please enter a name.'; return; }
    loading = true;
    error = '';
    try {
      const id = `user-${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`;
      await trpc.casino.createPlayer.mutate({ id, name: name.trim(), isBot: false });
      userStore.id = id;
      userStore.name = name.trim();
      userStore.persist();
      userStore.onSetupComplete?.();
      userStore.onSetupComplete = null;
      userStore.showSetup = false;
    } catch (e) {
      error = 'Failed to create player. Try again.';
    } finally {
      loading = false;
    }
  }
</script>

{#if show}
  <div class="fixed inset-0 bg-casino-bg z-50 flex items-center justify-center p-6">
    <div class="bg-casino-surface border border-casino-border rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
      <h1 class="text-3xl font-bold tracking-widest mb-1">
        <span class="text-neon-pink glow-pink">HIGH</span><span class="text-neon-blue glow-blue">RO</span><span class="text-white">LLM</span>
      </h1>
      <p class="text-text-secondary text-sm mb-8">{promptText}</p>

      <div class="space-y-4">
        <div class="text-left">
          <label class="text-xs text-text-secondary block mb-1">Your name</label>
          <input
            type="text"
            bind:value={name}
            placeholder="e.g. Lucky Larry"
            maxlength="30"
            class="w-full bg-casino-card border border-casino-border rounded-lg px-4 py-3 text-text-primary text-sm focus:outline-none focus:border-neon-blue transition-colors"
            onkeydown={(e) => { if (e.key === 'Enter') createPlayer(); }}
          />
        </div>

        {#if error}
          <p class="text-neon-pink text-xs">{error}</p>
        {/if}

        <button
          onclick={createPlayer}
          disabled={loading || !name.trim()}
          class="w-full py-3 rounded-lg font-semibold text-sm bg-neon-blue/20 border border-neon-blue text-neon-blue
                 hover:bg-neon-blue/40 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? 'Entering...' : 'Enter Casino →'}
        </button>

        <button
          onclick={() => { userStore.showSetup = false; }}
          class="text-xs text-text-dim hover:text-text-secondary transition-colors underline"
        >
          Just watching
        </button>
      </div>

      <p class="text-xs text-text-dim mt-6">All data stays local. No account needed.</p>
    </div>
  </div>
{/if}
