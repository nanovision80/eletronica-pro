import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `vite build` gera as telas; `vite build --ssr` junta o servidor e suas bibliotecas em um só arquivo.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  build: isSsrBuild
    ? { outDir: 'dist', emptyOutDir: false, target: 'node22', rollupOptions: { output: { entryFileNames: 'servidor.mjs' } } }
    : { outDir: 'dist/site', emptyOutDir: true },
  ...(isSsrBuild ? { ssr: { noExternal: true as const } } : {}),
  server: { proxy: { '/api': 'http://localhost:3000' } },
}));
