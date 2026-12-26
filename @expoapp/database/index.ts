import * as SQLite from 'expo-sqlite';
import { migrateDigitalTimeFeatureRequests } from './migrations';

const DATABASE_NAME = 'neupapp.db';
const DATABASE_VERSION = 2;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

// Opens the local SQLite database and applies any pending schema upgrades once.
export function getDatabase() {
  if (!databasePromise) {
    databasePromise = initializeDatabase();
  }

  return databasePromise;
}

// Creates the initial app tables and records the installed schema version.
async function initializeDatabase() {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);

  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS app_metadata (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      app_identifier TEXT NOT NULL,
      app_name TEXT NOT NULL,
      website_host TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
      source TEXT NOT NULL DEFAULT 'device'
    );

    CREATE INDEX IF NOT EXISTS usage_events_started_at_idx
      ON usage_events (started_at);
    CREATE INDEX IF NOT EXISTS usage_events_app_identifier_started_at_idx
      ON usage_events (app_identifier, started_at);
    CREATE INDEX IF NOT EXISTS usage_events_website_host_started_at_idx
      ON usage_events (website_host, started_at);
  `);

  const currentVersion = await database.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );

  if ((currentVersion?.user_version ?? 0) < DATABASE_VERSION) {
    await database.withTransactionAsync(async () => {
      await migrateDigitalTimeFeatureRequests(database);
      await database.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
    });
  }

  return database;
}
