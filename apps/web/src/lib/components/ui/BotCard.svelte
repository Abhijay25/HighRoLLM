<script lang="ts">
  import BotAvatar from './BotAvatar.svelte';
  import TraitBar from './TraitBar.svelte';

  interface Props {
    id: string; name: string; badge: string; mood: string;
    chips: number; cash: number;
    traitDaring: number; traitPatience: number; traitBluffing: number;
    backstory?: string;
  }
  let { name, badge, mood, chips, cash, traitDaring, traitPatience, traitBluffing, backstory }: Props = $props();

  const MOOD_EMOJI: Record<string, string> = {
    happy: '😄', excited: '🤩', neutral: '😐', frustrated: '😤',
    sad: '😞', cocky: '😏', nervous: '😰', focused: '🎯',
  };

  let expanded = $state(false);
  const total = $derived(chips + cash);
</script>

<div class="border-b border-casino-border/50 hover:bg-casino-card/40 transition-colors cursor-pointer"
     onclick={() => expanded = !expanded}>
  <div class="px-3 py-2.5 flex items-center gap-2">
    <BotAvatar {name} {badge} size="sm" />
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-1.5">
        <span class="text-sm font-medium text-text-primary truncate">{name}</span>
        <span class="text-xs text-text-dim">{MOOD_EMOJI[mood] ?? '😐'}</span>
      </div>
      <div class="text-xs text-text-secondary">${total.toLocaleString()}</div>
    </div>
    <span class="text-xs text-text-dim capitalize px-1.5 py-0.5 rounded bg-casino-border/50">{badge}</span>
  </div>

  {#if expanded}
    <div class="px-3 pb-3 space-y-1.5">
      {#if backstory}
        <p class="text-xs text-text-secondary italic leading-relaxed">{backstory}</p>
      {/if}
      <TraitBar label="Daring" value={traitDaring} color="pink" />
      <TraitBar label="Patience" value={traitPatience} color="blue" />
      <TraitBar label="Bluffing" value={traitBluffing} color="green" />
    </div>
  {/if}
</div>
