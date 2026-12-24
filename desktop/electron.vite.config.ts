import { resolve } from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

export default defineConfig(({ mode }) => ({
  main: {
    define: {
      // Build-time: harness hanya ada di `electron-vite build --mode harness`.
      __FLIPFILE_HARNESS__: JSON.stringify(mode === 'harness'),
    },
    build: {
      externalizeDeps: {
        exclude: ['@flipfile/shared'],
      },
    },
  },
  preload: {
    build: {
      externalizeDeps: false,
    },
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve(import.meta.dirname, 'src/renderer/src'),
      },
    },
    plugins: [react(), tailwindcss()],
  },
}));
