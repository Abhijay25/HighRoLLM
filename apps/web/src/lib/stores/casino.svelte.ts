import { trpc } from '$lib/trpc.js';

interface Room {
  id: string;
  name: string;
  gameType: string;
  minBet: number;
  maxBet: number;
  tables: Table[];
}

interface Table {
  id: string;
  roomId: string;
  label: string;
  maxSeats: number;
  minPlayers: number;
  status: string;
  seatPlayerIds: string;
}

interface PlayerInfo {
  id: string;
  name: string;
  isBot: boolean;
  cash: number;
  chips: number;
}

class CasinoStore {
  rooms = $state<Room[]>([]);
  players = $state<PlayerInfo[]>([]);
  loading = $state(false);
  activeTableId = $state<string | null>(null);

  async loadRooms() {
    this.loading = true;
    try {
      this.rooms = await trpc.casino.rooms.query() as Room[];
    } finally {
      this.loading = false;
    }
  }

  async loadPlayers() {
    this.players = await trpc.casino.players.query() as PlayerInfo[];
  }

  get totalMoneyInPlay(): number {
    return this.players.reduce((sum, p) => sum + p.cash + p.chips, 0);
  }

  get botPlayers(): PlayerInfo[] {
    return this.players.filter((p) => p.isBot);
  }
}

export const casinoStore = new CasinoStore();
