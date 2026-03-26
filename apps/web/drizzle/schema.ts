import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

export const players = sqliteTable('players', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  isBot: integer('is_bot', { mode: 'boolean' }).notNull().default(false),
  cash: real('cash').notNull().default(10000),
  chips: real('chips').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
});

export const botProfiles = sqliteTable('bot_profiles', {
  id: text('id').primaryKey(), // same as players.id
  backstory: text('backstory').notNull().default(''),
  speechStyle: text('speech_style').notNull().default(''),
  personalityBadge: text('personality_badge').notNull().default('neutral'),
  traitDaring: real('trait_daring').notNull().default(0.5),
  traitPatience: real('trait_patience').notNull().default(0.5),
  traitBluffing: real('trait_bluffing').notNull().default(0.5),
  traitSociable: real('trait_sociable').notNull().default(0.5),
  traitSuperstitious: real('trait_superstitious').notNull().default(0.5),
  mood: text('mood').notNull().default('neutral'),
  evolutionLog: text('evolution_log').notNull().default('[]'),
  catchphrases: text('catchphrases').notNull().default('[]'),
});

export const botMemories = sqliteTable('bot_memories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  botId: text('bot_id').notNull().references(() => players.id),
  summary: text('summary').notNull(),
  outcome: text('outcome').notNull(),
  gameType: text('game_type').notNull(),
  chipsWon: real('chips_won').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
});

export const botStats = sqliteTable('bot_stats', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  botId: text('bot_id').notNull().references(() => players.id),
  gameType: text('game_type').notNull(),
  handsPlayed: integer('hands_played').notNull().default(0),
  handsWon: integer('hands_won').notNull().default(0),
  totalChipsWon: real('total_chips_won').notNull().default(0),
  totalChipsLost: real('total_chips_lost').notNull().default(0),
  biggestWin: real('biggest_win').notNull().default(0),
  biggestLoss: real('biggest_loss').notNull().default(0),
});

export const rooms = sqliteTable('rooms', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  gameType: text('game_type').notNull(),
  minBet: real('min_bet').notNull().default(25),
  maxBet: real('max_bet').notNull().default(500),
});

export const tables = sqliteTable('tables', {
  id: text('id').primaryKey(),
  roomId: text('room_id').notNull().references(() => rooms.id),
  label: text('label').notNull(),
  maxSeats: integer('max_seats').notNull().default(6),
  minPlayers: integer('min_players').notNull().default(2),
  status: text('status').notNull().default('waiting'),
  seatPlayerIds: text('seat_player_ids').notNull().default('[]'),
});

export const gameLog = sqliteTable('game_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tableId: text('table_id').notNull().references(() => tables.id),
  eventType: text('event_type').notNull(),
  playerId: text('player_id'),
  data: text('data').notNull().default('{}'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// ── Relations (required for Drizzle `with` queries) ───────────────────────────

export const roomsRelations = relations(rooms, ({ many }) => ({
  tables: many(tables),
}));

export const tablesRelations = relations(tables, ({ one, many }) => ({
  room: one(rooms, { fields: [tables.roomId], references: [rooms.id] }),
  logs: many(gameLog),
}));

export const gameLogRelations = relations(gameLog, ({ one }) => ({
  table: one(tables, { fields: [gameLog.tableId], references: [tables.id] }),
}));

export const botMemoriesRelations = relations(botMemories, ({ one }) => ({
  player: one(players, { fields: [botMemories.botId], references: [players.id] }),
}));

export const botStatsRelations = relations(botStats, ({ one }) => ({
  player: one(players, { fields: [botStats.botId], references: [players.id] }),
}));
