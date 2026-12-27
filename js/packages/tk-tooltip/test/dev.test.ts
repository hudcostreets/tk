import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/** `DEV` as a browser bundle sees it: `src/dev.ts` compiled, with `process.env.NODE_ENV` replaced by `define` the way
 *  Vite, esbuild, Rolldown and webpack do, and no `process` global. */
function devIn(define: string): boolean {
  const js = ts.transpileModule(readFileSync(new URL('../src/dev.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText.replaceAll('process.env.NODE_ENV', JSON.stringify(define))
  const exports: { DEV?: boolean } = {}
  // `process` is a parameter, left undefined: a browser has none
  new Function('exports', 'process', js)(exports, undefined)
  return exports.DEV!
}

describe('DEV', () => {
  it("is on in a bundler's development build, and off in its production build", () => {
    expect([devIn('development'), devIn('production')]).toEqual([true, false])
  })
})
