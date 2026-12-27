declare const process: { env: { NODE_ENV?: string } }

/** Whether the app is in development, so tk can warn about mistakes. `process.env.NODE_ENV` is read bare, as React
 *  reads it: a bundler's `define` replaces all of it, and a production build then drops the warnings. (A `typeof
 *  process` check would stay behind, and be false in a browser.) Like React, it needs a bundler or a `process`. */
export const DEV = process.env.NODE_ENV !== 'production'
