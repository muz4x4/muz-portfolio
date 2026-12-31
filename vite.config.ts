import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { collectLicences } from './scripts/licences.ts';
import { ALLOWED_HOSTS } from './src/providers/allowedHosts.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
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
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: collectLicences(root) });
    },
  };
}

let outDir = 'dist';
const rememberOutDir = (): Plugin => ({ name: 'remember-out-dir', configResolved(found) { outDir = found.build.outDir; } });

/**
 * Says what each stored file must add up to, so the browser refuses any other. Just after a release GitHub can still
 * hand out the page of the version before. Stored with the new files, that page asks for a script that is gone, and
 * the app opens blank from then on (an iPhone, 31 December 2026).
 */
const withChecksums = (entries: { url: string; revision: string | null; size: number }[]) => ({
  manifest: entries.map((entry) => {
    const file = resolve(root, outDir, entry.url);
    return existsSync(file) ? { ...entry, integrity: `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}` } : entry;
  }),
});

export default defineConfig({
  base: '/muz-portfolio/',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    securityPolicy(),
    releaseFiles(),
    rememberOutDir(),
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
            urlPattern: new RegExp(`/muz-portfolio/${READER_FOLDER}/`),
            handler: 'CacheFirst',
            // Its three files. Older ones are dropped when an update changes them.
            options: { cacheName: 'muz-portfolio-reader', expiration: { maxEntries: 3 } },
          },
        ],
        importScripts: ['worker-fetch.js'],
        manifestTransforms: [withChecksums],
        cleanupOutdatedCaches: true,
        // All of Muz's apps share one address, so keep this app's cache apart.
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
