import { getDatabase } from './index';

export type DigitalTimeEntry = {
  id: string;
  appIdentifier: string;
  appName: string;
  websiteHost: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  source: string;
};

type DigitalTimeRow = {
  id: string;
  app_identifier: string;
  app_name: string;
  website_host: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  source: string;
};

export type DigitalTimeRange = {
  start: string;
  end: string;
};

// Stores one measured app or website usage interval in the local database.
export async function saveDigitalTimeEntry(
  entry: Omit<DigitalTimeEntry, 'id'> & { id?: string },
) {
  const database = await getDatabase();

  await database.runAsync(
    `INSERT INTO usage_events (
      id, app_identifier, app_name, website_host, started_at, ended_at, duration_seconds, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id ?? createEntryId(),
    entry.appIdentifier,
    entry.appName,
    entry.websiteHost,
    entry.startedAt,
    entry.endedAt,
    Math.max(0, Math.floor(entry.durationSeconds)),
    entry.source,
  );
}

// Replaces device-collected usage rows for a report range to avoid duplicate refreshes.
export async function replaceDeviceDigitalTimeEntries(
  range: DigitalTimeRange,
  entries: Array<Omit<DigitalTimeEntry, 'id'>>,
) {
  const database = await getDatabase();

  await database.withTransactionAsync(async () => {
    await database.runAsync(
      `DELETE FROM usage_events
       WHERE source = 'device' AND started_at < ? AND ended_at > ?`,
      range.end,
      range.start,
    );

    for (const entry of entries) {
      await database.runAsync(
        `INSERT INTO usage_events (
          id, app_identifier, app_name, website_host, started_at, ended_at, duration_seconds, source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'device')`,
        createEntryId(),
        entry.appIdentifier,
        entry.appName,
        entry.websiteHost,
        entry.startedAt,
        entry.endedAt,
        Math.max(0, Math.floor(entry.durationSeconds)),
      );
    }
  });
}

// Reads usage intervals that overlap the requested date range.
export async function getDigitalTimeEntries(range: DigitalTimeRange) {
  const database = await getDatabase();
  const rows = await database.getAllAsync<DigitalTimeRow>(
    `SELECT id, app_identifier, app_name, website_host, started_at, ended_at, duration_seconds, source
     FROM usage_events
     WHERE started_at < ? AND ended_at > ?
     ORDER BY started_at DESC`,
    range.end,
    range.start,
  );

  return rows.map(mapDigitalTimeRow);
}

// Aggregates stored usage by app and optional website for a report period.
export async function getDigitalTimeSummary(range: DigitalTimeRange) {
  const database = await getDatabase();
  return database.getAllAsync<{
    app_identifier: string;
    app_name: string;
    website_host: string | null;
    duration_seconds: number;
  }>(
    `SELECT app_identifier, app_name, website_host, SUM(duration_seconds) AS duration_seconds
     FROM usage_events
     WHERE started_at < ? AND ended_at > ?
     GROUP BY app_identifier, app_name, website_host
     ORDER BY duration_seconds DESC`,
    range.end,
    range.start,
  );
}

// Aggregates stored device usage into local calendar days for the report chart.
export async function getDigitalTimeDailySummary(range: DigitalTimeRange) {
  const database = await getDatabase();
  return database.getAllAsync<{
    usage_date: string;
    duration_seconds: number;
  }>(
    `SELECT strftime('%Y-%m-%d', started_at, 'localtime') AS usage_date,
            SUM(duration_seconds) AS duration_seconds
     FROM usage_events
     WHERE started_at < ? AND ended_at > ?
     GROUP BY usage_date
     ORDER BY usage_date`,
    range.end,
    range.start,
  );
}

// Converts a SQLite usage row to the app-facing Digital Time entry shape.
function mapDigitalTimeRow(row: DigitalTimeRow): DigitalTimeEntry {
  return {
    id: row.id,
    appIdentifier: row.app_identifier,
    appName: row.app_name,
    websiteHost: row.website_host,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    source: row.source,
  };
}

// Generates a UUID-shaped local identifier for SQLite records.
function createEntryId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export type DigitalTimeFeatureRequest = {
  id: string;
  requestedFeatures: string[];
  browserName: string | null;
  details: string | null;
  status: string;
  createdAt: string;
};

type DigitalTimeFeatureRequestRow = {
  id: string;
  requested_features: string;
  browser_name: string | null;
  details: string | null;
  status: string;
  created_at: string;
};

// Saves a user's opt-in request for future website usage capabilities locally.
export async function saveDigitalTimeFeatureRequest(request: {
  requestedFeatures: string[];
  browserName: string | null;
  details: string | null;
}) {
  const database = await getDatabase();
  const id = createEntryId();

  await database.runAsync(
    `INSERT INTO digital_time_feature_requests (id, requested_features, browser_name, details)
     VALUES (?, ?, ?, ?)`,
    id,
    JSON.stringify(request.requestedFeatures),
    request.browserName,
    request.details,
  );

  return id;
}

// Reads saved feature requests in newest-first order for confirmation and review.
export async function getDigitalTimeFeatureRequests() {
  const database = await getDatabase();
  const rows = await database.getAllAsync<DigitalTimeFeatureRequestRow>(
    `SELECT id, requested_features, browser_name, details, status, created_at
     FROM digital_time_feature_requests
     ORDER BY created_at DESC`,
  );

  return rows.map((row): DigitalTimeFeatureRequest => ({
    id: row.id,
    requestedFeatures: JSON.parse(row.requested_features) as string[],
    browserName: row.browser_name,
    details: row.details,
    status: row.status,
    createdAt: row.created_at,
  }));
}
