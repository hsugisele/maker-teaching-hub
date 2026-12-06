import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          lottery: path.resolve(__dirname, 'tools/lottery/index.html'),
          'laser-tag': path.resolve(__dirname, 'tools/laser-tag/index.html'),
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets and non-Vite-bundled static directories (data, assets,
      // typing, future-tool) into dist/ so all relative URLs resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const copyTargets: Array<[string, string]> = [
            [path.resolve(__dirname, 'src/assets'), path.resolve(distDir, 'src/assets')],
            [path.resolve(__dirname, 'data'), path.resolve(distDir, 'data')],
            [path.resolve(__dirname, 'assets'), path.resolve(distDir, 'assets')],
            [path.resolve(__dirname, 'tools/typing'), path.resolve(distDir, 'tools/typing')],
            [path.resolve(__dirname, 'tools/future-tool'), path.resolve(distDir, 'tools/future-tool')],
          ];

          for (const [srcPath, destPath] of copyTargets) {
            if (fs.existsSync(srcPath)) {
              fs.cpSync(srcPath, destPath, {recursive: true, force: true});
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
