// @ts-check
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

/**
 * Injects the list of built files into dist/sw.js so the app works offline.
 * The cache version changes whenever the content of any file changes.
 * @returns {import('astro').AstroIntegration}
 */
function precache() {
  return {
    name: 'pastille-precache',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        const entries = await readdir(root, { recursive: true, withFileTypes: true });
        const files = entries
          .filter((entry) => entry.isFile())
          .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
          // _headers configures the host and is not served as a file.
          .filter((file) => file !== 'sw.js' && file !== '_headers')
          .sort();

        const hash = createHash('sha256');
        for (const file of files) {
          hash.update(file);
          hash.update(await readFile(join(root, file)));
        }

        // A page is cached under the address visitors use: the host redirects ".../index.html" there.
        const urls = files.map((file) => `/${file.replace(/(^|\/)index\.html$/, '$1')}`);
        const swPath = join(root, 'sw.js');
        const source = await readFile(swPath, 'utf8');
        await writeFile(
          swPath,
          source
            .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
            .replace("['__PRECACHE__']", JSON.stringify(urls)),
        );
      },
    },
  };
}

export default defineConfig({
  // Not the default 4321, to avoid clashing with other Astro projects (the service worker is bound to the port).
  server: { port: 4330 },
  devToolbar: { enabled: false },
  // The content security policy (public/_headers) forbids inline styles and scripts.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [precache()],
});
