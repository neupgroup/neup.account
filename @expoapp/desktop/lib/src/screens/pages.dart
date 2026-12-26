import 'package:flutter/material.dart';

import '../data/app_repository.dart';

// Provides a centered, scrollable page frame for desktop content.
class PageFrame extends StatelessWidget {
  const PageFrame({required this.title, required this.child, super.key, this.subtitle});

  final String title;
  final String? subtitle;
  final Widget child;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 980),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(36, 34, 36, 48),
            children: [
              Text(title, style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700, color: const Color(0xFF173D35))),
              if (subtitle != null) ...[const SizedBox(height: 8), Text(subtitle!, style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: Colors.black54))],
              const SizedBox(height: 28),
              child,
            ],
          ),
        ),
      );
}

// Shows the desktop home dashboard and feature shortcuts.
class HomePage extends StatelessWidget {
  const HomePage({required this.onNavigate, super.key});
  final ValueChanged<int> onNavigate;

  @override
  Widget build(BuildContext context) => PageFrame(
        title: 'Welcome back, Alex',
        subtitle: 'Your NeupApp workspace, ready on desktop.',
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Card(child: Padding(padding: const EdgeInsets.all(22), child: Row(children: [
            const Icon(Icons.search, size: 26), const SizedBox(width: 14),
            Expanded(child: Text('Search anything', style: Theme.of(context).textTheme.titleMedium?.copyWith(color: Colors.black54))),
            const Icon(Icons.keyboard_return, color: Colors.black45),
          ])),),
          const SizedBox(height: 20),
          const _WeatherCard(),
          const SizedBox(height: 28),
          Text('Continue with', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16),
          Wrap(spacing: 14, runSpacing: 14, children: [
            _ShortcutCard(label: 'Search', icon: Icons.search, onTap: () => onNavigate(1)),
            _ShortcutCard(label: 'Updates', icon: Icons.notifications_none, onTap: () => onNavigate(2)),
            _ShortcutCard(label: 'Profile', icon: Icons.person_outline, onTap: () => onNavigate(3)),
            _ShortcutCard(label: 'Connectivity', icon: Icons.wifi, onTap: () => onNavigate(4)),
            _ShortcutCard(label: 'Digital Time', icon: Icons.schedule, onTap: () => onNavigate(5)),
          ]),
        ]),
      );
}

// Renders the weather location prompt from the mobile home screen.
class _WeatherCard extends StatelessWidget {
  const _WeatherCard();

  @override
  Widget build(BuildContext context) => Card(
        color: const Color(0xFFEEF5FB),
        child: Padding(padding: const EdgeInsets.all(22), child: Row(children: [
          const Icon(Icons.wb_sunny_outlined, color: Color(0xFFF4B740), size: 34),
          const SizedBox(width: 16),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('WEATHER', style: Theme.of(context).textTheme.labelMedium?.copyWith(letterSpacing: 1.2, color: const Color(0xFF557D8C))),
            const SizedBox(height: 8),
            Text('Add your location', style: Theme.of(context).textTheme.titleLarge?.copyWith(color: const Color(0xFF23434F))),
            const Text('See local conditions and today’s forecast here.'),
          ])),
        ])),
      );
}

// Renders one desktop shortcut card.
class _ShortcutCard extends StatelessWidget {
  const _ShortcutCard({required this.label, required this.icon, required this.onTap});
  final String label;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 150,
        child: Card(child: InkWell(borderRadius: BorderRadius.circular(20), onTap: onTap, child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 28, color: const Color(0xFF287465)),
          const SizedBox(height: 14),
          Text(label, style: Theme.of(context).textTheme.titleMedium),
        ])))),
      );
}

// Provides a functional search field and matching empty state.
class SearchPage extends StatefulWidget {
  const SearchPage({super.key});
  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  final _query = TextEditingController();
  @override
  void dispose() { _query.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) => PageFrame(title: 'Search', subtitle: 'Search across NeupApp.', child: TextField(
        controller: _query,
        autofocus: true,
        decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: 'Search anything', filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none)),
      ));
}

// Shows the Updates placeholder used by the mobile app.
class UpdatesPage extends StatelessWidget {
  const UpdatesPage({super.key});
  @override
  Widget build(BuildContext context) => const PageFrame(title: 'Updates', subtitle: 'Your latest NeupApp updates will appear here.', child: _PlaceholderCard(icon: Icons.notifications_none, title: 'You’re all caught up', body: 'There are no updates to show yet.'));
}

// Shows profile entries and links to desktop feature screens.
class ProfilePage extends StatelessWidget {
  const ProfilePage({required this.onNavigate, super.key});
  final ValueChanged<int> onNavigate;
  @override
  Widget build(BuildContext context) => PageFrame(title: 'Profile', subtitle: 'Settings and connected services.', child: Column(children: [
        _ProfileRow(icon: Icons.schedule, title: 'Digital Time', subtitle: 'See time spent across apps and sites', onTap: () => onNavigate(5)),
        _ProfileRow(icon: Icons.devices, title: 'My devices', subtitle: 'Manage your connected devices', onTap: () => onNavigate(6)),
        _ProfileRow(icon: Icons.wifi, title: 'Connectivity', subtitle: 'View and manage Wi-Fi networks', onTap: () => onNavigate(4)),
      ]));
}

// Renders one profile setting row.
class _ProfileRow extends StatelessWidget {
  const _ProfileRow({required this.icon, required this.title, required this.subtitle, required this.onTap});
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Card(margin: const EdgeInsets.only(bottom: 10), child: ListTile(leading: CircleAvatar(backgroundColor: const Color(0xFFEAF2E3), child: Icon(icon, color: const Color(0xFF173D35))), title: Text(title), subtitle: Text(subtitle), trailing: const Icon(Icons.chevron_right), onTap: onTap));
}

// Lists locally managed networks and exposes add, connect, and remove flows.
class ConnectivityPage extends StatefulWidget {
  const ConnectivityPage({required this.repository, super.key});
  final AppRepository repository;
  @override
  State<ConnectivityPage> createState() => _ConnectivityPageState();
}

class _ConnectivityPageState extends State<ConnectivityPage> {
  List<Map<String, Object?>> _networks = [];
  String? _message;
  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async { final networks = await widget.repository.loadWifiNetworks(); if (mounted) setState(() => _networks = networks); }

  Future<void> _addNetwork() async {
    final ssid = TextEditingController();
    final password = TextEditingController();
    bool isOpen = false;
    final accepted = await showDialog<bool>(context: context, builder: (context) => StatefulBuilder(builder: (context, setDialog) => AlertDialog(
          title: const Text('Add Wi-Fi network'),
          content: SizedBox(width: 420, child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: ssid, decoration: const InputDecoration(labelText: 'Network name (SSID)')),
            if (!isOpen) TextField(controller: password, obscureText: true, decoration: const InputDecoration(labelText: 'Password')),
            CheckboxListTile(value: isOpen, contentPadding: EdgeInsets.zero, title: const Text('Open network (no password)'), onChanged: (value) => setDialog(() => isOpen = value ?? false)),
          ])),
          actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Save'))],
        )));
    if (accepted != true) return;
    final networkName = ssid.text.trim();
    if (networkName.isEmpty || (!isOpen && password.text.length < 8)) {
      setState(() => _message = 'Enter a network name and a password of at least 8 characters, or choose Open network.');
      return;
    }
    await widget.repository.saveWifi(ssid: networkName, isOpen: isOpen, password: password.text);
    await _load();
  }

  @override
  Widget build(BuildContext context) => PageFrame(title: 'Connectivity', subtitle: 'Manage network details saved in NeupApp.', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Align(alignment: Alignment.centerRight, child: FilledButton.icon(onPressed: _addNetwork, icon: const Icon(Icons.add), label: const Text('Add network'))),
        const SizedBox(height: 16),
        const _CapabilityNotice(icon: Icons.wifi_find, title: 'Nearby Wi-Fi scanning', body: 'The system Wi-Fi scan and connection plugin is not configured for desktop yet. Add a network manually, or connect using your operating system’s network controls.'),
        const SizedBox(height: 14),
        if (_networks.isEmpty) const _PlaceholderCard(icon: Icons.wifi, title: 'No networks added', body: 'Add a Wi-Fi network to keep its details in NeupApp.') else ..._networks.map((network) => Card(child: ListTile(
          leading: const Icon(Icons.wifi),
          title: Text(network['ssid']! as String),
          subtitle: Text((network['is_open']! as int) == 1 ? 'Open network' : 'Password saved locally'),
          trailing: Wrap(spacing: 8, children: [OutlinedButton(onPressed: () => setState(() => _message = 'Use your system network menu to connect to ${network['ssid']}. NeupApp does not change OS network settings yet.'), child: const Text('Connect')), IconButton(tooltip: 'Remove network', onPressed: () async { await widget.repository.deleteWifi(network['id']! as String); await _load(); }, icon: const Icon(Icons.delete_outline))]),
        ))),
        if (_message != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_message!, style: TextStyle(color: Theme.of(context).colorScheme.primary))),
      ]));
}

// Shows Digital Time report UI and persists feature requests locally.
class DigitalTimePage extends StatefulWidget {
  const DigitalTimePage({required this.repository, super.key});
  final AppRepository repository;
  @override
  State<DigitalTimePage> createState() => _DigitalTimePageState();
}

class _DigitalTimePageState extends State<DigitalTimePage> {
  bool _week = false;
  final Set<String> _features = {};
  final _browser = TextEditingController();
  final _details = TextEditingController();
  static const _options = ['Browser usage', 'Website activity', 'App launches', 'Daily reports'];

  @override
  void dispose() { _browser.dispose(); _details.dispose(); super.dispose(); }

  Future<void> _requestFeatures() async {
    if (_features.isEmpty) return;
    await widget.repository.saveFeatureRequest(features: _features.toList(), browser: _browser.text.trim().isEmpty ? null : _browser.text.trim(), details: _details.text.trim().isEmpty ? null : _details.text.trim());
    if (mounted) {
      setState(() { _features.clear(); _browser.clear(); _details.clear(); });
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Feature request saved on this device.')));
    }
  }

  @override
  Widget build(BuildContext context) => PageFrame(title: 'Digital Time', subtitle: 'Understand how you spend time on your device.', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SegmentedButton<bool>(segments: const [ButtonSegment(value: false, label: Text('Today')), ButtonSegment(value: true, label: Text('This week'))], selected: {_week}, onSelectionChanged: (selection) => setState(() => _week = selection.first)),
        const SizedBox(height: 18),
        Card(child: Padding(padding: const EdgeInsets.all(24), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_week ? 'TOTAL SCREEN TIME THIS WEEK' : 'TOTAL SCREEN TIME TODAY', style: Theme.of(context).textTheme.labelMedium?.copyWith(letterSpacing: 1)),
          const SizedBox(height: 12),
          Text('—', style: Theme.of(context).textTheme.displayMedium?.copyWith(color: const Color(0xFF173D35), fontWeight: FontWeight.w700)),
          const Text('Desktop usage collection is not enabled yet.'),
          const SizedBox(height: 18),
          const _CapabilityNotice(icon: Icons.privacy_tip_outlined, title: 'Usage data stays on this device', body: 'Windows, Linux, and macOS require separate platform integrations to collect app activity. This desktop version does not collect it yet.'),
        ]))),
        const SizedBox(height: 24),
        Text('More website insights', style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 8),
        const Text('Tell us which browser and website tracking details you want Digital Time to support.'),
        const SizedBox(height: 10),
        Wrap(spacing: 8, children: _options.map((option) => FilterChip(label: Text(option), selected: _features.contains(option), onSelected: (selected) => setState(() => selected ? _features.add(option) : _features.remove(option)))).toList()),
        const SizedBox(height: 12),
        TextField(controller: _browser, decoration: const InputDecoration(labelText: 'Browser (optional)')),
        TextField(controller: _details, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Details (optional)')),
        const SizedBox(height: 12),
        Align(alignment: Alignment.centerRight, child: FilledButton(onPressed: _features.isEmpty ? null : _requestFeatures, child: const Text('Save feature request'))),
      ]));
}

// Explains that connected device discovery is not yet integrated on desktop.
class MyDevicesPage extends StatelessWidget {
  const MyDevicesPage({super.key});
  @override
  Widget build(BuildContext context) => const PageFrame(title: 'My devices', subtitle: 'Manage your connected devices.', child: _PlaceholderCard(icon: Icons.devices, title: 'Device discovery is not connected', body: 'Bluetooth discovery needs a native Flutter plugin for each desktop operating system. Add and manage devices from your system Bluetooth settings for now.'));
}

// Displays a compact empty-state card.
class _PlaceholderCard extends StatelessWidget {
  const _PlaceholderCard({required this.icon, required this.title, required this.body});
  final IconData icon;
  final String title;
  final String body;
  @override
  Widget build(BuildContext context) => Card(child: Padding(padding: const EdgeInsets.all(24), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, size: 30, color: const Color(0xFF287465)),
        const SizedBox(width: 18),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: Theme.of(context).textTheme.titleMedium), const SizedBox(height: 6), Text(body, style: const TextStyle(color: Colors.black54))])),
      ])));
}

// Explains a platform capability that needs a native integration.
class _CapabilityNotice extends StatelessWidget {
  const _CapabilityNotice({required this.icon, required this.title, required this.body});
  final IconData icon;
  final String title;
  final String body;
  @override
  Widget build(BuildContext context) => Card(color: const Color(0xFFF0F5F2), child: ListTile(leading: Icon(icon, color: const Color(0xFF287465)), title: Text(title), subtitle: Text(body)));
}
