import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function copyDirSync(src: string, dest: string) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function serveAndCopyStaticData(): Plugin {
  const rootDir = __dirname;
  return {
    name: 'serve-and-copy-static-data',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        if (urlPath.startsWith('/data/') || urlPath.startsWith('/assets/logos/')) {
          const filePath = path.join(rootDir, urlPath.slice(1));
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const ext = path.extname(filePath).toLowerCase();
            res.setHeader(
              'Content-Type',
              ext === '.json'
                ? 'application/json; charset=utf-8'
                : ext === '.png'
                  ? 'image/png'
                  : 'application/octet-stream'
            );
            res.setHeader('Access-Control-Allow-Origin', '*');
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      const distDir = path.join(rootDir, 'dist');
      copyDirSync(path.join(rootDir, 'data'), path.join(distDir, 'data'));
      copyDirSync(path.join(rootDir, 'assets', 'logos'), path.join(distDir, 'assets', 'logos'));
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/kktc-secim-2026/' : '/',
  plugins: [react(), serveAndCopyStaticData()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
}));
