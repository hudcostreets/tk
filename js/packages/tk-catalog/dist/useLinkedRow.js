import { useEffect, useRef } from 'react';
/**
 * Lands a link to `#<id>` on its row once the row exists, as if the page had loaded with the row in it: scrolled to,
 * and highlighted by `:target`. A single-page app renders after the browser has looked for the hash, and scrolling
 * from a script doesn't set `:target` (only navigating does), so this takes the hash off the URL and navigates to it.
 * Pass `ready` false until the rows are rendered. Runs once.
 */
export function useLinkedRow(ready = true) {
    const done = useRef(false);
    useEffect(() => {
        if (done.current || !ready)
            return;
        done.current = true;
        const { hash, pathname, search } = location;
        if (!hash || !document.getElementById(decodeURIComponent(hash.slice(1))))
            return;
        history.replaceState(history.state, '', pathname + search);
        location.replace(hash);
    }, [ready]);
}
//# sourceMappingURL=useLinkedRow.js.map