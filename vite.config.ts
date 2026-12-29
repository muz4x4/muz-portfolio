import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { collectLicences } from './scripts/licences.ts';
import { ALLOWED_HOSTS } from './src/providers/allowedHosts.ts';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Where the build puts the files that read screenshots. */
const READER_FOLDER = 'reader';

/** Lets the app load only its own files and contact only the price providers in use. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  // The chart library and React set styles on elements directly.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "worker-src 'self'",
  `connect-src 'self' ${ALLOWED_HOSTS.join(' ')}`,
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Adds the security policy to the built page. Left out while developing, where it would block live reload. */
function securityPolicy(): Plugin {
  return {
    name: 'security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' },
    ],
  };
}

/** Publishes the version number, so a running copy can name a new one, and the licences of what is bundled. */
function releaseFiles(): Plugin {
  return {
    name: 'release-files',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version })}\n` });
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: collectLicences(fileURLToPath(new URL('.', import.meta.url))) });
    },
  };
}

export default defineConfig({
  // Relative, so the same build works in a folder of an address and at the top of one of its own.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    securityPolicy(),
    releaseFiles(),
    VitePWA({
      // src/services/updates.ts registers the worker and decides when to switch versions.
      injectRegister: false,
      registerType: 'prompt',
      manifest: {
        name: 'Muz Portfolio',
        short_name: 'Muz Portfolio',
        description: 'A private stock and cash tracker. No ads, no tracking.',
        lang: 'en-AU',
        display: 'standalone',
        background_color: '#15161c',
        theme_color: '#15161c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The PDF reader's worker is the one .mjs file.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,webp,woff2}', 'licences.txt'],
        // The screenshot reader is about 7 MB and some people never use it, so it is kept from its first use instead.
        globIgnores: ['worker-fetch.js', `${READER_FOLDER}/**`],
        runtimeCaching: [
          {
            urlPattern: new RegExp(`/${READER_FOLDER}/[^/]+/[^/]+$`),
            handler: 'CacheFirst',
            // Its three files. Older ones are dropped when an update changes them.
            options: { cacheName: 'muz-portfolio-reader', expiration: { maxEntries: 3 } },
          },
        ],
        importScripts: ['worker-fetch.js'],
        cleanupOutdatedCaches: true,
        // Muz's other apps share the old address, so keep this app's cache apart. A new name would download everything again.
        cacheId: 'muz-portfolio',
      },
    }),
  ],
  // The security policy refuses fonts written into the stylesheet, so keep every file separate.
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        // Tesseract looks for its language file by name, so the hash goes in the folder instead.
        assetFileNames: ({ originalFileNames }) =>
          originalFileNames.some((name) => name.includes('tesseract')) ? `${READER_FOLDER}/[hash]/[name][extname]` : 'assets/[name]-[hash][extname]',
      },
    },
  },
  test: { environment: 'node', restoreMocks: false, include: ['{src,scripts}/**/*.test.{ts,tsx}'] },
});
