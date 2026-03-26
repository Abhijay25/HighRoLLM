<script lang="ts">
  interface Props { name: string; badge?: string; size?: 'sm' | 'md' | 'lg'; }
  let { name, badge = 'neutral', size = 'md' }: Props = $props();

  const BADGE_STYLES: Record<string, string> = {
    daring: 'bg-neon-pink/20 border-neon-pink text-neon-pink',
    cautious: 'bg-neon-blue/20 border-neon-blue text-neon-blue',
    'wild-card': 'bg-neon-purple/20 border-neon-purple text-neon-purple',
    sharp: 'bg-neon-green/20 border-neon-green text-neon-green',
  };

  const SIZE_CLASSES: Record<string, string> = {
    sm: 'w-6 h-6 text-xs',
    md: 'w-10 h-10 text-base',
    lg: 'w-14 h-14 text-xl',
  };

  const style = $derived(BADGE_STYLES[badge] ?? 'bg-casino-border border-casino-border text-text-secondary');
  const sizeClass = $derived(SIZE_CLASSES[size]);
</script>
<div class="rounded-full border-2 flex items-center justify-center font-bold shrink-0 {style} {sizeClass}">
  {name[0]?.toUpperCase()}
</div>
