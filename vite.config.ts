import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds one self-contained index.html (three.js inlined) so it can be
// opened anywhere, including as a Claude artifact on phone and desktop.
export default defineConfig({
  plugins: [viteSingleFile()],
  base: "./",
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
});
