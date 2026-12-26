import 'dart:convert';
import 'dart:math';

import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'app_database.dart';

// Provides local persistence for Wi-Fi entries and Digital Time requests.
class AppRepository {
  AppRepository(this._database);

  final AppDatabase _database;

  // Reads app-managed Wi-Fi entries in display order.
  Future<List<Map<String, Object?>>> loadWifiNetworks() async =>
      _database.database.query('saved_wifi_networks', orderBy: 'ssid COLLATE NOCASE');

  // Inserts or updates a saved network record.
  Future<void> saveWifi({required String ssid, required bool isOpen, required String password}) async {
    await _database.database.insert(
      'saved_wifi_networks',
      {'id': _createUuid(), 'ssid': ssid, 'is_open': isOpen ? 1 : 0, 'password': isOpen ? null : password},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  // Deletes an app-managed network by its stable ID.
  Future<void> deleteWifi(String id) async {
    await _database.database.delete('saved_wifi_networks', where: 'id = ?', whereArgs: [id]);
  }

  // Saves a requested set of future Digital Time capabilities.
  Future<void> saveFeatureRequest({required List<String> features, String? browser, String? details}) async {
    await _database.database.insert('digital_time_feature_requests', {
      'id': _createUuid(),
      'requested_features': jsonEncode(features),
      'browser_name': browser,
      'details': details,
    });
  }

  // Generates a locally unique UUID-shaped identifier.
  String _createUuid() {
    final random = Random.secure();
    String segment(int length) => List.generate(length, (_) => random.nextInt(16).toRadixString(16)).join();
    return '${segment(8)}-${segment(4)}-4${segment(3)}-${(8 + random.nextInt(4)).toRadixString(16)}${segment(3)}-${segment(12)}';
  }
}
