/**
 * Seed script: creates rooms, tables, and bot players.
 * Run with: pnpm seed
 */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { mkdirSync } from 'fs';
import { players, botProfiles, rooms, tables, settings } from '../drizzle/schema.js';

const DB_PATH = process.env.DATABASE_URL ?? 'data/highrollm.db';
mkdirSync('data', { recursive: true });

const sqlite = new Database(DB_PATH);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
const db = drizzle(sqlite);

// Run migrations to create/update tables.
// Silently skip if tables already exist (e.g. from a prior db:push).
try {
  migrate(db, { migrationsFolder: './drizzle/migrations' });
} catch (err: unknown) {
  const cause = (err as { cause?: unknown }).cause;
  const causeMsg = cause instanceof Error ? cause.message : String(cause);
  if (!causeMsg.includes('already exists')) throw err;
}

// ── Rooms & Tables ──────────────────────────────────────────────────────────

await db.insert(rooms).values([
  { id: 'room-poker', name: 'Poker Room', gameType: 'poker', minBet: 25, maxBet: 500 },
  { id: 'room-blackjack', name: 'Blackjack Lounge', gameType: 'blackjack', minBet: 10, maxBet: 200 },
  { id: 'room-slots', name: 'Slots Floor', gameType: 'slots', minBet: 25, maxBet: 100 },
]).onConflictDoNothing();

await db.insert(tables).values([
  { id: 'table-poker-1', roomId: 'room-poker', label: 'Table 1', maxSeats: 6, minPlayers: 2, status: 'waiting' },
  { id: 'table-poker-2', roomId: 'room-poker', label: 'Table 2', maxSeats: 6, minPlayers: 2, status: 'waiting' },
  { id: 'table-bj-1', roomId: 'room-blackjack', label: 'Table 1', maxSeats: 5, minPlayers: 1, status: 'waiting' },
  { id: 'table-slots-1', roomId: 'room-slots', label: 'Machine 1', maxSeats: 1, minPlayers: 1, status: 'waiting' },
  { id: 'table-slots-2', roomId: 'room-slots', label: 'Machine 2', maxSeats: 1, minPlayers: 1, status: 'waiting' },
  { id: 'table-slots-3', roomId: 'room-slots', label: 'Machine 3', maxSeats: 1, minPlayers: 1, status: 'waiting' },
]).onConflictDoNothing();

// ── Bot Personalities ────────────────────────────────────────────────────────

const BOTS = [
  {
    id: 'bot-daring-dan', name: 'Daring Dan',
    traits: { daring: 0.9, patience: 0.2, bluffing: 0.8, sociable: 0.7, superstitious: 0.3 },
    badge: 'daring', backstory: "Dan came to the casino after winning big in Vegas. He lives for the rush.",
    speech: 'Loud, boastful, loves big bets', mood: 'excited',
    catchphrases: ['All in, baby!', "Let's gooo!", 'Scared money don\'t make money.'],
  },
  {
    id: 'bot-cautious-carol', name: 'Cautious Carol',
    traits: { daring: 0.2, patience: 0.9, bluffing: 0.3, sociable: 0.5, superstitious: 0.6 },
    badge: 'cautious', backstory: "Carol plays the percentages. She's read every poker book ever written.",
    speech: 'Measured, analytical, occasional dry humor', mood: 'focused',
    catchphrases: ['The odds favor caution.', 'Patience is a virtue.', 'I only play premium hands.'],
  },
  {
    id: 'bot-wild-card-wes', name: 'Wild Card Wes',
    traits: { daring: 0.7, patience: 0.4, bluffing: 0.95, sociable: 0.6, superstitious: 0.8 },
    badge: 'wild-card', backstory: "Wes is unpredictable. Nobody knows if he's bluffing or not — including Wes.",
    speech: 'Cryptic, unpredictable, sometimes rhymes', mood: 'neutral',
    catchphrases: ['The cards know...', 'Trust the chaos.', 'What even is a hand?'],
  },
  {
    id: 'bot-sharp-sam', name: 'Sharp Sam',
    traits: { daring: 0.5, patience: 0.7, bluffing: 0.6, sociable: 0.4, superstitious: 0.1 },
    badge: 'sharp', backstory: "Former finance bro who calculates pot odds mid-conversation.",
    speech: 'Precise, uses poker terminology, occasional smugness', mood: 'neutral',
    catchphrases: ['The EV is clear.', 'I\'m committed to this line.', 'Classic fundamental error.'],
  },
];

for (const bot of BOTS) {
  await db.insert(players).values({
    id: bot.id, name: bot.name, isBot: true, cash: 5000, chips: 0,
  }).onConflictDoNothing();

  await db.insert(botProfiles).values({
    id: bot.id,
    backstory: bot.backstory,
    speechStyle: bot.speech,
    personalityBadge: bot.badge,
    traitDaring: bot.traits.daring,
    traitPatience: bot.traits.patience,
    traitBluffing: bot.traits.bluffing,
    traitSociable: bot.traits.sociable,
    traitSuperstitious: bot.traits.superstitious,
    mood: bot.mood,
    catchphrases: JSON.stringify(bot.catchphrases),
  }).onConflictDoNothing();
}

// ── Default Settings ─────────────────────────────────────────────────────────

await db.insert(settings).values([
  { key: 'startingCash', value: '10000' },
  { key: 'devMode', value: 'true' },
  { key: 'llmProvider', value: 'groq' },
  { key: 'groqModel', value: 'llama-3.3-70b-versatile' },
  { key: 'botChatEnabled', value: 'false' },
  { key: 'maxBotsPerTable', value: '4' },
]).onConflictDoNothing();

console.log('✅ Seeded: 3 rooms, 6 tables (poker×2, blackjack×1, slots×3), 4 bots, default settings');
sqlite.close();
