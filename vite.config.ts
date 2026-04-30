import { defineConfig } from 'vite';

// VITE_BASE is set by the GitHub Pages workflow to "/<repo-name>/".
// Locally and on root-domain hosts (Vercel/Netlify), it stays "/".
const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  server: {
    port: 5173,
    host: true,
    strictPort: false
  },
  build: {
    target: 'es2020',
    sourcemap: false
  }
});
