import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'fs';
import * as schema from '../../../drizzle/schema.js';

const DB_PATH = process.env.DATABASE_URL ?? 'data/highrollm.db';

// Ensure the data directory exists
mkdirSync('data', { recursive: true });

const sqlite = new Database(DB_PATH);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
export type DB = typeof db;
