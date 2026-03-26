import { trpc } from '$lib/trpc.js';
import { userStore } from './user.svelte.js';

export interface RoomData {
  id: string;
  name: string;
  gameType: string;
  minBet: number;
  maxBet: number;
  tables: TableData[];
}

export interface TableData {
  id: string;
  roomId: string;
  label: string;
  maxSeats: number;
  minPlayers: number;
  status: string;
  seatPlayerIds: string;
}

export interface PlayerData {
  id: string;
  name: string;
  isBot: boolean;
  cash: number;
  chips: number;
}

export interface BotProfileData {
  id: string;
  personalityBadge: string;
  mood: string;
  traitDaring: number;
  traitPatience: number;
  traitBluffing: number;
  traitSociable: number;
  traitSuperstitious: number;
  backstory: string;
}

class CasinoStore {
  rooms = $state<RoomData[]>([]);
  players = $state<PlayerData[]>([]);
  botProfiles = $state<BotProfileData[]>([]);
  /** Tracks balance deltas since last poll: playerId → change in total (cash+chips). */
  balanceDeltas = $state<Map<string, number>>(new Map());
  loading = $state(false);
  activeTableId = $state<string | null>(null);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private prevTotals = new Map<string, number>();

  async loadAll() {
    this.loading = true;
    try {
      const [rooms, players, profiles] = await Promise.all([
        trpc.casino.rooms.query(),
        trpc.casino.players.query(),
        trpc.casino.botProfiles.query(),
      ]);
      this.rooms = rooms as RoomData[];
      this.players = players as PlayerData[];
      this.botProfiles = profiles as BotProfileData[];
      // Snapshot initial totals
      for (const p of this.players) this.prevTotals.set(p.id, p.cash + p.chips);
    } finally {
      this.loading = false;
    }
  }

  /** Start polling player balances + rooms every intervalMs. */
  startPolling(intervalMs = 5000) {
    this.stopPolling();
    this.pollTimer = setInterval(() => this.refreshLive(), intervalMs);
  }

  stopPolling() {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
  }

  private async refreshLive() {
    try {
      const [rooms, players] = await Promise.all([
        trpc.casino.rooms.query(),
        trpc.casino.players.query(),
      ]);
      this.rooms = rooms as RoomData[];
      // Compute deltas before updating
      const newDeltas = new Map<string, number>();
      for (const p of players as PlayerData[]) {
        const prev = this.prevTotals.get(p.id);
        const curr = p.cash + p.chips;
        if (prev !== undefined && curr !== prev) {
          newDeltas.set(p.id, curr - prev);
        }
        this.prevTotals.set(p.id, curr);
      }
      this.balanceDeltas = newDeltas;
      this.players = players as PlayerData[];
      const me = (players as PlayerData[]).find(p => p.id === userStore.id);
      if (me) { userStore.cash = me.cash; userStore.chips = me.chips; }
    } catch { /* silent — non-critical polling */ }
  }

  async loadRooms() {
    this.rooms = (await trpc.casino.rooms.query()) as RoomData[];
  }

  async loadPlayers() {
    this.players = (await trpc.casino.players.query()) as PlayerData[];
    this.botProfiles = (await trpc.casino.botProfiles.query()) as BotProfileData[];
  }

  get totalMoneyInPlay(): number {
    return this.players.reduce((sum, p) => sum + p.cash + p.chips, 0);
  }

  get botPlayers(): PlayerData[] {
    return this.players.filter((p) => p.isBot);
  }

  getBotProfile(id: string): BotProfileData | undefined {
    return this.botProfiles.find((p) => p.id === id);
  }

  /** Returns the table label + game type a player is seated at, or null. */
  getPlayerTable(playerId: string): { label: string; gameType: string; tableId: string } | null {
    for (const room of this.rooms) {
      for (const table of room.tables) {
        const seats: string[] = JSON.parse(table.seatPlayerIds ?? '[]');
        if (seats.includes(playerId)) {
          return { label: table.label, gameType: room.gameType, tableId: table.id };
        }
      }
    }
    return null;
  }
}

export const casinoStore = new CasinoStore();
