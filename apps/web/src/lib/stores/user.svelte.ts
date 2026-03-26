class UserStore {
  id = $state<string | null>(null);
  name = $state('Player');
  cash = $state(10000);
  chips = $state(0);
  soundEnabled = $state(true);

  get totalAssets(): number {
    return this.cash + this.chips;
  }
}

export const userStore = new UserStore();
