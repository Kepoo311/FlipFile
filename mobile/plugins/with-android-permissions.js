// Plugin Expo lokal: menjaga izin Android tetap minimal pada build release,
// tetapi dev build tetap bisa terhubung ke Metro (butuh INTERNET).
//
// `app.json` → `android.blockedPermissions` membuang INTERNET + SYSTEM_ALERT_WINDOW
// dari manifest utama (termasuk kontribusi library seperti expo-file-system).
// Manifest varian debug/debugOptimized ditulis ulang di sini: hanya INTERNET
// yang dikembalikan agar Metro/redbox tetap berfungsi saat pengembangan.
const { withDangerousMod } = require('expo/config-plugins');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const DEBUG_MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Dev build: INTERNET diperlukan untuk Metro; SYSTEM_ALERT_WINDOW tidak. -->
    <uses-permission android:name="android.permission.INTERNET"/>

    <application android:usesCleartextTraffic="true" tools:targetApi="28" tools:ignore="GoogleAppIndexingWarning" tools:replace="android:usesCleartextTraffic" />
</manifest>
`;

module.exports = function withAndroidPermissions(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      for (const variant of ['debug', 'debugOptimized']) {
        const dir = path.join(root, 'app', 'src', variant);
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, 'AndroidManifest.xml'), DEBUG_MANIFEST, 'utf8');
      }
      return cfg;
    },
  ]);
};
