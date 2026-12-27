import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const src = (pkg: string) => fileURLToPath(new URL(`../packages/${pkg}/src/index.ts`, import.meta.url))

export default defineConfig({
  plugins: [react()],
  // The packages' source, so edits show without a build
  resolve: {
    alias: [
      ...['tk-catalog', 'tk-multi-select', 'tk-replay', 'tk-toggle', 'tk-tooltip'].map(pkg => ({ find: new RegExp(`^${pkg}$`), replacement: src(pkg) })),
      { find: /^tk-replay\/record$/, replacement: src('tk-replay').replace(/index\.ts$/, 'record.ts') },
    ],
  },
  server: {
    port: 5445,
    host: true,
    allowedHosts: true,
  },
})
