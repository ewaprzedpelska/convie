import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

// Po buildzie: wygeneruj sw.js z listą wszystkich plików (offline po pierwszym wczytaniu).
function swPlugin() {
  let outDir;
  return {
    name: 'convie-sw',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = walk(outDir).filter((f) => f !== 'sw.js' && !f.endsWith('.map'));
      const hash = crypto.createHash('sha1');
      for (const f of files) hash.update(f).update(fs.readFileSync(path.join(outDir, f)));
      const tpl = fs.readFileSync(path.resolve('scripts/sw-template.js'), 'utf8');
      const list = ['./', ...files.map((f) => './' + f)];
      fs.writeFileSync(path.join(outDir, 'sw.js'), tpl.replace('__VERSION__', hash.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}

// base './' = działa pod dowolnym adresem (np. GitHub Pages: /nazwa-repo/)
export default defineConfig({
  base: './',
  plugins: [swPlugin()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['libraw-wasm', 'heic-to', '@jsquash/webp'] },
  server: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } },
});
