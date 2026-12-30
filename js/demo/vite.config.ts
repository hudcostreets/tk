import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const src = (pkg: string) => fileURLToPath(new URL(`../packages/${pkg}/src/index.ts`, import.meta.url))

export default defineConfig({
  plugins: [react()],
  // The packages' source, so edits show without a build
  resolve: {
    alias: [
      ...['tk-catalog', 'tk-gradient', 'tk-keyframes', 'tk-movie', 'tk-multi-select', 'tk-replay', 'tk-toggle', 'tk-tooltip'].map(pkg => ({ find: new RegExp(`^${pkg}$`), replacement: src(pkg) })),
      ...['react', 'record'].map(entry => ({ find: new RegExp(`^tk-movie/${entry}$`), replacement: src('tk-movie').replace(/index\.ts$/, `${entry}.ts`) })),
    ],
  },
  build: {
    rollupOptions: {
      input: { main: fileURLToPath(new URL('index.html', import.meta.url)), movie: fileURLToPath(new URL('movie.html', import.meta.url)) },
    },
  },
  server: {
    port: 5445,
    host: true,
    allowedHosts: true,
  },
})
