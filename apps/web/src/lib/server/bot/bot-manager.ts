// Manages active bot instances — maps botId to their personality + seat.
import { loadPersonality } from './personality.js';
import { getRecentMemories } from './memory.js';
import type { BotPersonality } from '../llm/prompt-builder.js';

interface BotSeat {
  botId: string;
  tableId: string;
  seatIndex: number;
}

class BotManager {
  private seats = new Map<string, BotSeat>(); // key: `${tableId}:${botId}`

  register(tableId: string, botId: string, seatIndex: number): void {
    this.seats.set(`${tableId}:${botId}`, { botId, tableId, seatIndex });
  }

  unregister(tableId: string, botId: string): void {
    this.seats.delete(`${tableId}:${botId}`);
  }

  getBotsAtTable(tableId: string): string[] {
    return [...this.seats.values()]
      .filter((s) => s.tableId === tableId)
      .map((s) => s.botId);
  }

  /** Load personality with recent memories attached. */
  async getPersonality(botId: string): Promise<BotPersonality | null> {
    const p = await loadPersonality(botId);
    if (!p) return null;
    p.memories = await getRecentMemories(botId, 5);
    return p;
  }
}

export const botManager = new BotManager();
