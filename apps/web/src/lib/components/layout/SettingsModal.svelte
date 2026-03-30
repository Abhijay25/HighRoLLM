<script lang="ts">
  import { trpc } from '$lib/trpc.js';
  import { userStore } from '$lib/stores/user.svelte.js';

  interface Props { open: boolean; onClose: () => void; }
  let { open, onClose }: Props = $props();

  let provider = $state('groq');
  let apiKey = $state('');
  let model = $state('');
  let startingCash = $state(10000);
  let maxBots = $state(4);
  let thinkTimeMs = $state(1500);
  let devMode = $state(true);
  let soundMaster = $state(true);
  let soundChips = $state(true);
  let soundAmbient = $state(false);
  let saving = $state(false);
  let saved = $state(false);
  let resetting = $state(false);
  let resetDone = $state(false);

  const PROVIDERS = ['groq', 'openrouter', 'anthropic', 'openai', 'ollama'];

  async function save() {
    saving = true;
    try {
      await Promise.all([
        trpc.settings.set.mutate({ key: 'llmProvider', value: provider }),
        trpc.settings.set.mutate({ key: 'llmModel', value: model }),
        trpc.settings.set.mutate({ key: 'startingCash', value: String(startingCash) }),
        trpc.settings.set.mutate({ key: 'maxBotsPerTable', value: String(maxBots) }),
        trpc.settings.set.mutate({ key: 'botThinkTimeMs', value: String(thinkTimeMs) }),
        trpc.settings.set.mutate({ key: 'devMode', value: String(devMode) }),
      ]);
      saved = true;
      setTimeout(() => { saved = false; }, 2000);
    } finally {
      saving = false;
    }
  }
</script>

{#if open}
  <!-- Backdrop -->
  <div class="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4"
       onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div class="bg-casino-surface border border-casino-border rounded-xl w-full max-w-lg shadow-2xl overflow-hidden">
      <!-- Header -->
      <div class="px-6 py-4 border-b border-casino-border flex items-center justify-between">
        <h2 class="text-lg font-bold text-text-primary">⚙ Settings</h2>
        <button onclick={onClose} class="text-text-dim hover:text-text-primary text-xl leading-none">×</button>
      </div>

      <div class="px-6 py-5 space-y-6 max-h-[70vh] overflow-y-auto">
        <!-- LLM Provider -->
        <section>
          <h3 class="text-xs font-semibold text-neon-blue uppercase tracking-wider mb-3">LLM Provider</h3>
          <div class="space-y-3">
            <div>
              <label class="text-xs text-text-secondary block mb-1">Provider</label>
              <select bind:value={provider}
                class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary">
                {#each PROVIDERS as p}
                  <option value={p}>{p}</option>
                {/each}
              </select>
            </div>
            {#if provider !== 'ollama'}
              <div>
                <label class="text-xs text-text-secondary block mb-1">API Key</label>
                <input type="password" bind:value={apiKey} placeholder="sk-..."
                  class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary" />
                <p class="text-xs text-text-dim mt-1">Stored locally only, never sent anywhere except the provider.</p>
              </div>
            {/if}
            <div>
              <label class="text-xs text-text-secondary block mb-1">Model (leave blank for default)</label>
              <input type="text" bind:value={model} placeholder="e.g. llama-3.3-70b-versatile"
                class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary" />
            </div>
          </div>
        </section>

        <!-- Game Settings -->
        <section>
          <h3 class="text-xs font-semibold text-neon-green uppercase tracking-wider mb-3">Game Settings</h3>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-xs text-text-secondary block mb-1">Starting Cash ($)</label>
              <input type="number" bind:value={startingCash} min="1000" max="1000000" step="1000"
                class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary" />
            </div>
            <div>
              <label class="text-xs text-text-secondary block mb-1">Max Bots / Table</label>
              <input type="number" bind:value={maxBots} min="1" max="12"
                class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary" />
            </div>
            <div>
              <label class="text-xs text-text-secondary block mb-1">Bot Think Time (ms)</label>
              <input type="number" bind:value={thinkTimeMs} min="500" max="5000" step="100"
                class="w-full bg-casino-card border border-casino-border rounded px-3 py-2 text-sm text-text-primary" />
            </div>
            <div class="flex items-end pb-2">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" bind:checked={devMode} class="accent-neon-green" />
                <span class="text-xs text-text-secondary">Dev Mode (compact prompts)</span>
              </label>
            </div>
          </div>
        </section>

        <!-- Reset -->
        <section>
          <h3 class="text-xs font-semibold text-neon-pink uppercase tracking-wider mb-3">Danger Zone</h3>
          <p class="text-xs text-text-secondary mb-3">
            Reset all players and bots to default cash values. Bot memories and personalities are preserved.
            All active games will be stopped and seats cleared.
          </p>
          <button
            onclick={async () => {
              resetting = true;
              try {
                await trpc.casino.resetBalances.mutate({ defaultCash: startingCash });
                resetDone = true;
                setTimeout(() => { resetDone = false; }, 2000);
              } catch (e) {
                console.error('Reset failed:', e);
              } finally {
                resetting = false;
              }
            }}
            disabled={resetting}
            class="px-4 py-2 rounded-lg text-sm font-medium bg-neon-pink/20 border border-neon-pink text-neon-pink
                   hover:bg-neon-pink/40 transition-colors disabled:opacity-50"
          >
            {#if resetDone}✓ Reset Complete{:else if resetting}Resetting...{:else}Reset All Balances{/if}
          </button>
        </section>

        <!-- Sound -->
        <section>
          <h3 class="text-xs font-semibold text-neon-yellow uppercase tracking-wider mb-3">Sound</h3>
          <div class="space-y-2">
            {#each [['soundMaster', soundMaster, 'Master sound', (v: boolean) => soundMaster = v],
                    ['soundChips', soundChips, 'Chip & card sounds', (v: boolean) => soundChips = v],
                    ['soundAmbient', soundAmbient, 'Ambient casino hum', (v: boolean) => soundAmbient = v]] as [key, val, label, setter]}
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={val as boolean} onchange={(e) => (setter as (v:boolean)=>void)((e.target as HTMLInputElement).checked)} class="accent-neon-yellow" />
                <span class="text-sm text-text-secondary">{label as string}</span>
              </label>
            {/each}
          </div>
        </section>
      </div>

      <!-- Footer -->
      <div class="px-6 py-4 border-t border-casino-border flex items-center justify-end gap-3">
        <button onclick={onClose} class="px-4 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
          Cancel
        </button>
        <button onclick={save} disabled={saving}
          class="px-5 py-2 rounded-lg text-sm font-medium bg-neon-blue/20 border border-neon-blue text-neon-blue hover:bg-neon-blue/30 transition-colors disabled:opacity-50">
          {#if saved}✓ Saved{:else if saving}Saving...{:else}Save Settings{/if}
        </button>
      </div>
    </div>
  </div>
{/if}
