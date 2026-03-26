import { trpc } from '$lib/trpc.js';

const STORAGE_KEY = 'highrollm_user';

function loadSaved(): { id: string | null; name: string; cash: number; chips: number } {
  if (typeof localStorage === 'undefined') return { id: null, name: 'Player', cash: 10000, chips: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { id: null, name: 'Player', cash: 10000, chips: 0 };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      id: (parsed.id as string) ?? null,
      name: (parsed.name as string) ?? 'Player',
      cash: typeof parsed.cash === 'number' ? parsed.cash : 10000,
      chips: typeof parsed.chips === 'number' ? parsed.chips : 0,
    };
  } catch {
    return { id: null, name: 'Player', cash: 10000, chips: 0 };
  }
}

const saved = loadSaved();

class UserStore {
  id = $state<string | null>(saved.id);
  name = $state(saved.name);
  cash = $state(saved.cash);
  chips = $state(saved.chips);
  soundEnabled = $state(true);
  showSetup = $state(false);
  onSetupComplete = $state<(() => void) | null>(null);

  get totalAssets(): number {
    return this.cash + this.chips;
  }

  persist(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: this.id, name: this.name, cash: this.cash, chips: this.chips }));
  }

  async refreshFromServer(): Promise<void> {
    if (!this.id) return;
    const players = await trpc.casino.players.query();
    const me = (players as { id: string; cash: number; chips: number }[]).find(p => p.id === this.id);
    if (me) { this.cash = me.cash; this.chips = me.chips; }
  }

  switchTo(player: { id: string; name: string; cash: number; chips: number }): void {
    if (player.id === this.id) return;
    this.id = player.id;
    this.name = player.name;
    this.cash = player.cash;
    this.chips = player.chips;
    this.persist();
  }
}

export const userStore = new UserStore();
