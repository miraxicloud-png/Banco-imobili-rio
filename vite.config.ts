import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

function pwaPrecacheManifestPlugin(): Plugin {
  return {
    name: 'pwa-precache-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const files: string[] = ['./', './index.html', './manifest.webmanifest', './offline.html'];
      const walk = (dir: string, relBase = '') => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            walk(full, rel);
          } else if (entry.name !== 'sw.js' && !entry.name.endsWith('.map')) {
            const url = `./${rel}`;
            if (!files.includes(url)) files.push(url);
          }
        }
      };
      walk(distDir);

      const original = fs.readFileSync(swPath, 'utf8');
      const updated = original.replace(
        '/*__PRECACHE_ASSETS__*/[]',
        JSON.stringify(files, null, 2)
      );
      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pwaPrecacheManifestPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
