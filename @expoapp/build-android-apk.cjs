const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const projectRoot = __dirname;
const generatedDirectory = path.join(projectRoot, 'generated', 'and.version');
const bundlePath = path.join(generatedDirectory, 'app-release.aab');
const apksPath = path.join(generatedDirectory, 'app-release.apks');
const apkPath = path.join(generatedDirectory, 'app-release.apk');
const androidHome = process.env.ANDROID_HOME || path.join(process.env.HOME || '', 'Library', 'Android', 'sdk');
const debugKeystorePath = path.join(projectRoot, 'android', 'app', 'debug.keystore');

// Run a command and stop with a readable message when it fails.
function runCommand(command, args, stdout = 'inherit') {
  const result = spawnSync(command, args, { cwd: projectRoot, stdio: ['inherit', stdout, 'inherit'] });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${command} exited with status ${result.status ?? 'unknown'}.`);
  }
}

// Resolve the bundletool executable from PATH or the Android SDK.
function resolveBundletool() {
  const executable = process.platform === 'win32' ? 'bundletool.bat' : 'bundletool';
  const candidates = [
    process.env.BUNDLETOOL,
    path.join(androidHome, 'cmdline-tools', 'latest', 'bin', executable),
    path.join(androidHome, 'tools', 'bin', executable),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return executable;
}

// Build a universal APK and retain bundletool's APK set for install:android.
function buildUniversalApk() {
  if (!fs.existsSync(bundlePath)) {
    throw new Error(`Android App Bundle not found: ${bundlePath}`);
  }

  fs.mkdirSync(generatedDirectory, { recursive: true });

  const bundletool = resolveBundletool();
  const args = [
    'build-apks',
    `--bundle=${bundlePath}`,
    `--output=${apksPath}`,
    '--mode=universal',
    '--overwrite',
  ];

  if (process.env.ANDROID_KEYSTORE) {
    args.push(
      `--ks=${process.env.ANDROID_KEYSTORE}`,
      `--ks-key-alias=${process.env.ANDROID_KEY_ALIAS || 'my-key-alias'}`,
      `--ks-pass=pass:${process.env.ANDROID_KEYSTORE_PASSWORD || ''}`,
      `--key-pass=pass:${process.env.ANDROID_KEY_PASSWORD || process.env.ANDROID_KEYSTORE_PASSWORD || ''}`,
    );
  } else if (fs.existsSync(debugKeystorePath)) {
    args.push(
      `--ks=${debugKeystorePath}`,
      '--ks-key-alias=androiddebugkey',
      '--ks-pass=pass:android',
      '--key-pass=pass:android',
    );
  }

  runCommand(bundletool, args);

  const apkFile = fs.openSync(apkPath, 'w');
  try {
    runCommand('unzip', ['-p', apksPath, 'universal.apk'], apkFile);
  } finally {
    fs.closeSync(apkFile);
  }

  console.log(`Universal APK created: ${apkPath}`);
  console.log(`APK set created: ${apksPath}`);
}

// Build the requested APK from the existing release bundle.
try {
  buildUniversalApk();
} catch (error) {
  console.error(`Android APK build failed: ${error.message}`);
  process.exitCode = 1;
}
