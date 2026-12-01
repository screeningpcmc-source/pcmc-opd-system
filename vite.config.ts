import fs from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

function emitCodeGsPlugin() {
  return {
    name: 'emit-code-gs',
    generateBundle(this: { emitFile: (asset: { type: 'asset'; fileName: string; source: string }) => void }) {
      const codeGsPath = path.resolve(__dirname, 'Code.gs');
      if (fs.existsSync(codeGsPath)) {
        const cleanCode = fs.readFileSync(codeGsPath, 'utf8').replace(/\r\n/g, '\n').trim() + '\n';
        this.emitFile({
          type: 'asset',
          fileName: 'Code.gs',
          source: cleanCode,
        });
      }
    },
  };
}

export default defineConfig(({command}) => {
  const rawBase = process.env.VITE_BASE_PATH;
  const isValidBasePath = Boolean(
    rawBase && (rawBase.startsWith('/') || rawBase.startsWith('./'))
  );
  const base = command === 'serve' ? '/' : isValidBasePath ? rawBase : './';

  return {
    base,
    plugins: [react(), tailwindcss(), emitCodeGsPlugin()],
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
