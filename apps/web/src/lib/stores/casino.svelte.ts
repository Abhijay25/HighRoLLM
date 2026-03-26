import { trpc } from '$lib/trpc.js';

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
  loading = $state(false);
  activeTableId = $state<string | null>(null);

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
    } finally {
      this.loading = false;
    }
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
}

export const casinoStore = new CasinoStore();
