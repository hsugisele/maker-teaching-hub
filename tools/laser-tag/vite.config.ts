import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: '/tools/laser-tag/',
    build: {
      outDir: 'dist/tools/laser-tag',
      emptyOutDir: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/tools/laser-tag/src/assets and ensures
      // dist/index.html exists alongside the subpath output.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distRoot = path.resolve(__dirname, 'dist');
          const subDistDir = path.resolve(distRoot, 'tools/laser-tag');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(subDistDir, 'src/assets');
          if (fs.existsSync(subDistDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const subIndex = path.resolve(subDistDir, 'index.html');
          const rootIndex = path.resolve(distRoot, 'index.html');
          if (fs.existsSync(subIndex)) {
            fs.copyFileSync(subIndex, rootIndex);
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
