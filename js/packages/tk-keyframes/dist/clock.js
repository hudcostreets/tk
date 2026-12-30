import { useEffect, useState } from 'react';
/** The clock's time, read every animation frame while `enabled`. It re-renders the component that calls it on each
 *  frame the time changes, so keep that component small. */
export function usePlayhead(clock, enabled = true) {
    const [t, setT] = useState(() => clock.current?.currentTime ?? 0);
    useEffect(() => {
        if (!enabled)
            return;
        let raf = 0;
        const tick = () => {
            const c = clock.current;
            if (c)
                setT(c.currentTime);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [clock, enabled]);
    return t;
}
//# sourceMappingURL=clock.js.map