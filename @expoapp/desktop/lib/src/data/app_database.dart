import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:path/path.dart' as path;
import 'package:path_provider/path_provider.dart';

// Owns the desktop SQLite connection and schema upgrades.
class AppDatabase {
  AppDatabase._();

  static final AppDatabase instance = AppDatabase._();
  Database? _database;

  // Opens the local database and creates app-owned tables on first launch.
  Future<void> initialize() async {
    final directory = await getApplicationSupportDirectory();
    await directory.create(recursive: true);
    _database ??= await databaseFactory.openDatabase(
      path.join(directory.path, 'neupapp-desktop.db'),
      options: OpenDatabaseOptions(
        version: 1,
        onCreate: (db, version) async {
          await db.execute('''
            CREATE TABLE app_metadata (
              key TEXT PRIMARY KEY NOT NULL,
              value TEXT NOT NULL,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
          ''');
          await db.execute('''
            CREATE TABLE digital_time_feature_requests (
              id TEXT PRIMARY KEY NOT NULL,
              requested_features TEXT NOT NULL,
              browser_name TEXT,
              details TEXT,
              status TEXT NOT NULL DEFAULT 'pending',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
          ''');
          await db.execute('''
            CREATE TABLE saved_wifi_networks (
              id TEXT PRIMARY KEY NOT NULL,
              ssid TEXT NOT NULL UNIQUE,
              is_open INTEGER NOT NULL,
              password TEXT
            )
          ''');
        },
      ),
    );
  }

  // Provides the initialized database to repositories.
  Database get database {
    final db = _database;
    if (db == null) throw StateError('Database has not been initialized.');
    return db;
  }
}
