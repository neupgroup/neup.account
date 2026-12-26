# NeupApp Desktop

Flutter client for Windows, Linux, and macOS. It is developed alongside the existing Expo mobile app and keeps its files isolated from Expo Router.

## Features included in the first desktop slice

- Home dashboard with search, weather placeholder, and app shortcuts.
- Search screen.
- Updates placeholder.
- Profile settings with routes to My Devices, Connectivity, and Digital Time.
- Locally saved Wi-Fi network entries, add/remove flows, and platform capability messaging.
- Digital Time report shell with Today/This week selection, feature request form, and explicit privacy notes.
- SQLite persistence for desktop-owned preferences and feature requests.

OS-managed Wi-Fi scanning, Bluetooth device discovery, and system-wide app usage reporting require native integrations and platform-specific permissions. The UI identifies unavailable capabilities and leaves clear boundaries for adding native plugins later.

## Initialize and run

Install Flutter and enable desktop support, then run from this directory:

```sh
flutter create --platforms=windows,linux,macos .
flutter pub get
flutter run -d <desktop-device>
```

On this Mac, Homebrew cannot currently install into `/opt/homebrew` because its directories are not writable by your user. Repair Homebrew ownership from Terminal, then install Flutter:

```sh
sudo chown -R "$(whoami)" /opt/homebrew
brew install --cask flutter
flutter doctor
```

The current machine also needs the full Xcode app for macOS desktop builds. Install Xcode from the App Store, then select it and complete first launch setup:

```sh
sudo xcode-select --switch /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -runFirstLaunch
```

If the Flutter SDK is already installed elsewhere, add its `bin` directory to `PATH` instead of installing a second copy.

On macOS, install full Xcode for macOS signing/build tools. Windows builds require the Visual Studio Desktop development with C++ workload. Linux builds require the Flutter Linux desktop prerequisites, including a C++ toolchain, CMake, Ninja, GTK development headers, and pkg-config. Each platform runner can be built on its native OS.
