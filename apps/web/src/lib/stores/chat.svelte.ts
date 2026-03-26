export type ChatEventType =
  | 'system'
  | 'player-action'
  | 'bot-speech'
  | 'win'
  | 'loss'
  | 'user-action';

export interface ChatEvent {
  id: number;
  type: ChatEventType;
  text: string;
  playerName?: string;
  timestamp: Date;
}

class ChatStore {
  events = $state<ChatEvent[]>([]);
  private counter = 0;

  add(type: ChatEventType, text: string, playerName?: string) {
    this.events = [
      ...this.events,
      { id: this.counter++, type, text, playerName, timestamp: new Date() },
    ];
    // Keep last 200 events
    if (this.events.length > 200) this.events = this.events.slice(-200);
  }

  clear() {
    this.events = [];
  }
}

export const chatStore = new ChatStore();
