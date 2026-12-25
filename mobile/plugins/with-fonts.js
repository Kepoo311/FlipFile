// Plugin Expo lokal: menyalin font lokal (Plus Jakarta Sans, Source Code Pro,
// ikon Lucide) ke `android/app/src/main/assets/fonts` saat prebuild. React
// Native Android membaca `assets/fonts/<Nama>.ttf` langsung lewat
// ReactFontManager (`fontFamily: '<Nama>'` pada Text) sehingga tidak perlu
// paket npm tambahan seperti expo-font.
const { withDangerousMod } = require('expo/config-plugins');
const { cp, mkdir, readdir } = require('node:fs/promises');
const path = require('node:path');

module.exports = function withFonts(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const sourceDir = path.join(cfg.modRequest.projectRoot, 'assets', 'fonts');
      const targetDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'assets',
        'fonts',
      );
      await mkdir(targetDir, { recursive: true });
      for (const file of await readdir(sourceDir)) {
        if (!file.toLowerCase().endsWith('.ttf')) continue;
        await cp(path.join(sourceDir, file), path.join(targetDir, file));
      }
      return cfg;
    },
  ]);
};
