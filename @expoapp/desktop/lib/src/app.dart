import 'package:flutter/material.dart';

import 'data/app_database.dart';
import 'screens/app_shell.dart';

// Defines the app theme and top-level shell for desktop navigation.
class NeupApp extends StatelessWidget {
  const NeupApp({super.key});

  @override
  Widget build(BuildContext context) {
    const forest = Color(0xFF173D35);
    return MaterialApp(
      title: 'NeupApp',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: forest, surface: const Color(0xFFF7F9F7)),
        scaffoldBackgroundColor: const Color(0xFFF7F9F7),
        useMaterial3: true,
        appBarTheme: const AppBarTheme(backgroundColor: Colors.white, foregroundColor: forest, elevation: 0),
        cardTheme: CardThemeData(color: Colors.white, elevation: 0, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
      ),
      home: AppShell(database: AppDatabase.instance),
    );
  }
}
