<script lang="ts">
  interface Props { label: string; value: number; color?: string; }
  let { label, value, color = 'blue' }: Props = $props();
  const segments = 5;
  const filled = $derived(Math.round(value * segments));
  const colorClass = $derived(color === 'pink' ? 'bg-neon-pink' : color === 'green' ? 'bg-neon-green' : 'bg-neon-blue');
</script>
<div class="flex items-center gap-1.5">
  <span class="text-xs text-text-dim w-14 shrink-0">{label}</span>
  <div class="flex gap-0.5">
    {#each Array(segments) as _, i}
      <div class="w-3 h-1.5 rounded-sm {i < filled ? colorClass : 'bg-casino-border'}"></div>
    {/each}
  </div>
</div>
