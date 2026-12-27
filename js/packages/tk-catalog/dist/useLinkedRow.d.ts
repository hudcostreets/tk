/**
 * Lands a link to `#<id>` on its row once the row exists, as if the page had loaded with the row in it: scrolled to,
 * and highlighted by `:target`. A single-page app renders after the browser has looked for the hash, and scrolling
 * from a script doesn't set `:target` (only navigating does), so this takes the hash off the URL and navigates to it.
 * Pass `ready` false until the rows are rendered. Runs once.
 */
export declare function useLinkedRow(ready?: boolean): void;
//# sourceMappingURL=useLinkedRow.d.ts.map