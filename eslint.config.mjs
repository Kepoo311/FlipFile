import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const publicSharedOnly = {
  group: ['@flipfile/shared/*', '@flipfile/shared/**'],
  message: 'Gunakan hanya ekspor publik @flipfile/shared.',
};

const noDeepSelfImport = (pkg) => ({
  group: [`${pkg}/*`, `${pkg}/**`],
  message: `Impor internal ${pkg} tidak diizinkan; gunakan berkas di dalam workspace ini.`,
});

const escapedSibling = (names) => ({
  regex: `^(?:\\.\\./)+(?:${names})(?:/|$)`,
  message: 'Jangan mengimpor internal workspace lain lewat jalur relatif.',
});

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/coverage/**',
      '**/.expo/**',
      '**/artifacts/**',
      '**/android/**',
      '**/ios/**',
      '**/expo-env.d.ts',
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-undef': 'off',
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            publicSharedOnly,
            noDeepSelfImport('@flipfile/desktop'),
            noDeepSelfImport('@flipfile/mobile'),
          ],
        },
      ],
    },
  },
  {
    files: ['shared/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.es2024,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'node:*',
                'fs',
                'fs/*',
                'path',
                'path/*',
                'os',
                'crypto',
                'child_process',
                'buffer',
                'stream',
                'process',
                'electron',
                'electron/*',
                'react',
                'react-dom',
                'react-native',
                'react-native/*',
                'expo',
                'expo-*',
                'expo/*',
                '@flipfile/desktop',
                '@flipfile/desktop/*',
                '@flipfile/mobile',
                '@flipfile/mobile/*',
                '@flipfile/shared/*',
                '@flipfile/shared/**',
              ],
              message: 'Core @flipfile/shared harus portabel tanpa Node, DOM, Electron, React Native atau Expo.',
            },
            escapedSibling('desktop|mobile'),
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Core tidak boleh memakai DOM.' },
        { name: 'document', message: 'Core tidak boleh memakai DOM.' },
        { name: 'navigator', message: 'Core tidak boleh memakai DOM.' },
        { name: 'localStorage', message: 'Core tidak boleh memakai DOM.' },
        { name: 'sessionStorage', message: 'Core tidak boleh memakai DOM.' },
        { name: 'XMLHttpRequest', message: 'Core tidak boleh memakai jaringan/DOM.' },
        { name: 'WebSocket', message: 'Core tidak boleh memakai jaringan/DOM.' },
        { name: 'fetch', message: 'Core tidak boleh melakukan panggilan jaringan.' },
        { name: 'Buffer', message: 'Gunakan Uint8Array, bukan Buffer Node.' },
        { name: 'process', message: 'Core tidak boleh bergantung pada process Node.' },
        { name: 'require', message: 'Core hanya memakai impor ES.' },
        { name: '__dirname', message: 'Core tidak boleh mengetahui lokasi berkas.' },
      ],
    },
  },
  {
    files: ['desktop/src/main/**/*.ts', 'desktop/src/preload/**/*.ts', 'desktop/electron.vite.config.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            publicSharedOnly,
            noDeepSelfImport('@flipfile/desktop'),
            {
              group: ['react-native', 'react-native/*', 'expo', 'expo/*', '@flipfile/mobile', '@flipfile/mobile/*'],
              message: 'Proses utama/preload desktop tidak boleh memakai modul Android.',
            },
            escapedSibling('mobile|shared|renderer'),
          ],
        },
      ],
    },
  },
  {
    files: ['desktop/src/renderer/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            publicSharedOnly,
            noDeepSelfImport('@flipfile/desktop'),
            {
              group: [
                'electron',
                'electron/*',
                'node:*',
                'fs',
                'fs/*',
                'path',
                'path/*',
                'child_process',
                'sharp',
                '@flipfile/mobile',
                '@flipfile/mobile/*',
              ],
              message: 'Renderer desktop tidak boleh mengakses Electron, Node, fs, sharp atau workspace mobile secara langsung.',
            },
            escapedSibling('main|preload|mobile|shared|desktop'),
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'require', message: 'Renderer tidak boleh memakai require.' },
        { name: 'process', message: 'Renderer tidak boleh memakai process Node.' },
        { name: 'Buffer', message: 'Renderer tidak boleh memakai Buffer Node.' },
        { name: '__dirname', message: 'Renderer tidak boleh memakai __dirname.' },
      ],
    },
  },
  {
    files: ['desktop/test/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            publicSharedOnly,
            noDeepSelfImport('@flipfile/desktop'),
            {
              group: ['electron', 'electron/*', '@flipfile/mobile', '@flipfile/mobile/*'],
              message: 'Tes desktop tidak boleh memakai Electron atau workspace mobile.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['mobile/*.config.js', 'mobile/plugins/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'no-undef': 'off',
    },
  },
  {
    files: ['mobile/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.es2024,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            publicSharedOnly,
            noDeepSelfImport('@flipfile/mobile'),
            {
              group: [
                'electron',
                'electron/*',
                'node:*',
                'fs',
                'fs/*',
                'path',
                'path/*',
                'child_process',
                'sharp',
                '@flipfile/desktop',
                '@flipfile/desktop/*',
              ],
              message: 'Aplikasi mobile tidak boleh memakai Electron, Node, fs, sharp atau workspace desktop.',
            },
            escapedSibling('desktop|shared'),
          ],
        },
      ],
    },
  },
];
