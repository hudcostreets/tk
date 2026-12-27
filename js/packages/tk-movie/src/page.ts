/** A 2D context to paint a frame onto */
export type MovieContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/**
 * What a page in movie mode offers an exporter, as `window.__movie`. The page owns the plan: it reads the range, length
 * and fps from its own URL, so a URL describes a whole movie, the same from every exporter.
 */
export interface MoviePage {
  /** How many frames the movie has */
  frames: number
  fps: number
  /** Shows frame `i`, resolving once it's fully drawn: its data, deck's layers, the map's tiles */
  seek(i: number): Promise<void>
  /**
   * Paints the frame shown onto a context the video's size: its canvases, and what it shows as HTML (a clock, a key, the
   * map's credits), which only a screenshot would see. For recording in the browser; server renders screenshot instead
   */
  draw?: ((ctx: MovieContext) => void) | undefined
}

declare global {
  interface Window {
    __movie?: MoviePage | undefined
  }
}

/** Puts `page` on `window` for exporters, until the returned function takes it off */
export function exposeMovie(page: MoviePage): () => void {
  window.__movie = page
  return () => {
    if (window.__movie === page) delete window.__movie
  }
}
