import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const CESIUM_BUILD_DIR = path.resolve(__dirname, 'node_modules/cesium/Build/Cesium');
const CESIUM_SUBDIRS = ['Assets', 'ThirdParty', 'Widgets', 'Workers'] as const;

const MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function cesiumStaticPlugin(): Plugin {
  return {
    name: 'cesium-static-assets',
    configureServer(server) {
      server.middlewares.use('/cesium', (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        const safeRel = path.normalize(cleanUrl).replace(/^(\.\.(\/|\\|$))+/, '');
        const filePath = path.join(CESIUM_BUILD_DIR, safeRel);
        if (!filePath.startsWith(CESIUM_BUILD_DIR)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle(error?: Error): void {
      if (error) return;
      const distCesium = path.resolve(__dirname, 'dist/cesium');
      fs.mkdirSync(distCesium, { recursive: true });
      for (const dir of CESIUM_SUBDIRS) {
        const src = path.join(CESIUM_BUILD_DIR, dir);
        const dest = path.join(distCesium, dir);
        if (fs.existsSync(src)) {
          fs.cpSync(src, dest, { recursive: true, force: true });
        }
      }
      const cesiumJsSrc = path.join(CESIUM_BUILD_DIR, 'Cesium.js');
      if (fs.existsSync(cesiumJsSrc)) {
        fs.copyFileSync(cesiumJsSrc, path.join(distCesium, 'Cesium.js'));
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      cesiumStaticPlugin(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
