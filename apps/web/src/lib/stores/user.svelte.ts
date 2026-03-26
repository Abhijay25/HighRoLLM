const STORAGE_KEY = 'highrollm_user';

function loadSaved(): { id: string | null; name: string } {
  if (typeof localStorage === 'undefined') return { id: null, name: 'Player' };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { id: null, name: 'Player' };
    return JSON.parse(raw) as { id: string; name: string };
  } catch {
    return { id: null, name: 'Player' };
  }
}

const saved = loadSaved();

class UserStore {
  id = $state<string | null>(saved.id);
  name = $state(saved.name);
  cash = $state(10000);
  chips = $state(0);
  soundEnabled = $state(true);
  showSetup = $state(false);
  onSetupComplete = $state<(() => void) | null>(null);

  get totalAssets(): number {
    return this.cash + this.chips;
  }

  persist(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: this.id, name: this.name }));
  }
}

export const userStore = new UserStore();
