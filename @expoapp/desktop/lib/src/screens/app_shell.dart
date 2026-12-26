import 'package:flutter/material.dart';

import '../data/app_database.dart';
import '../data/app_repository.dart';
import 'pages.dart';

// Hosts the desktop navigation rail and active feature page.
class AppShell extends StatefulWidget {
  const AppShell({required this.database, super.key});

  final AppDatabase database;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _selectedIndex = 0;
  late final AppRepository _repository = AppRepository(widget.database);

  static const _destinations = [
    NavigationRailDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: Text('Home')),
    NavigationRailDestination(icon: Icon(Icons.search), label: Text('Search')),
    NavigationRailDestination(icon: Icon(Icons.notifications_none), label: Text('Updates')),
    NavigationRailDestination(icon: Icon(Icons.person_outline), label: Text('Profile')),
  ];

  @override
  Widget build(BuildContext context) {
    final pages = [
      HomePage(onNavigate: _navigate),
      const SearchPage(),
      const UpdatesPage(),
      ProfilePage(onNavigate: _navigate),
      ConnectivityPage(repository: _repository),
      DigitalTimePage(repository: _repository),
      const MyDevicesPage(),
    ];
    final isPrimary = _selectedIndex < _destinations.length;
    return Scaffold(
      body: Row(
        children: [
          NavigationRail(
            extended: MediaQuery.sizeOf(context).width >= 900,
            selectedIndex: isPrimary ? _selectedIndex : 3,
            onDestinationSelected: (index) => setState(() => _selectedIndex = index),
            destinations: _destinations,
            leading: Padding(
              padding: const EdgeInsets.symmetric(vertical: 26),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.blur_on, color: Color(0xFF287465), size: 28),
                if (MediaQuery.sizeOf(context).width >= 900) ...[
                  const SizedBox(width: 12),
                  Text('NeupApp', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
                ],
              ]),
            ),
          ),
          const VerticalDivider(width: 1),
          Expanded(child: IndexedStack(index: _selectedIndex, children: pages)),
        ],
      ),
    );
  }

  // Switches to one of the desktop feature pages.
  void _navigate(int index) => setState(() => _selectedIndex = index);
}
