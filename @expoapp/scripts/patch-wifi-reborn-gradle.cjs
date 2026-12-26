const fs = require('node:fs');
const path = require('node:path');

const wifiGradlePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'react-native-wifi-reborn',
  'android',
  'build.gradle',
);

// Quotes Gradle extra-property names used by react-native-wifi-reborn.
function patchWifiGradleProperties() {
  if (!fs.existsSync(wifiGradlePath)) {
    throw new Error('react-native-wifi-reborn Android build file was not found.');
  }

  const originalGradle = fs.readFileSync(wifiGradlePath, 'utf8');
  let patchedGradle = originalGradle;

  for (const property of ['compileSdkVersion', 'minSdkVersion', 'targetSdkVersion']) {
    const invalidLookup = new RegExp(`safeExtGet\\(${property},`, 'g');
    patchedGradle = patchedGradle.replace(invalidLookup, `safeExtGet('${property}',`);
  }

  if (patchedGradle !== originalGradle) {
    fs.writeFileSync(wifiGradlePath, patchedGradle);
  }
}

patchWifiGradleProperties();
