import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    css: {
      modules: {
        localsConvention: 'camelCaseOnly' as const,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        '@renderer': path.resolve(__dirname, 'src/renderer'),
        '@features': path.resolve(__dirname, 'src/renderer/features'),
        '@shared': path.resolve(__dirname, 'src/renderer/shared'),
        '@stores': path.resolve(__dirname, 'src/renderer/stores'),
        '@electron-shared': path.resolve(__dirname, 'electron/shared'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
