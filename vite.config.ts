import { defineConfig } from 'vite';

// GitHub Pages serves the site at /<repo-name>/. Override with BASE=/ for other hosts.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? (process.env.BASE ?? '/blind-trust/') : '/',
  server: { port: 5173, open: false },
}));
