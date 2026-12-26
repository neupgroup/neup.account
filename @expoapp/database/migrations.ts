import type * as SQLite from 'expo-sqlite';

// Adds the local queue for user requests about future Digital Time capabilities.
export async function migrateDigitalTimeFeatureRequests(database: SQLite.SQLiteDatabase) {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS digital_time_feature_requests (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      requested_features TEXT NOT NULL,
      browser_name TEXT,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS digital_time_feature_requests_created_at_idx
      ON digital_time_feature_requests (created_at);
  `);
}
