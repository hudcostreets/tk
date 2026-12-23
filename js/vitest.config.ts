import { defineConfig } from 'vitest/config'

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['packages/*/test/**/*.test.{ts,tsx}'],
    // Node 25+ has a `localStorage` of its own (empty without `--localstorage-file`), which hides happy-dom's
    poolOptions: { forks: { execArgv: ['--no-experimental-webstorage'] } },
  },
})
