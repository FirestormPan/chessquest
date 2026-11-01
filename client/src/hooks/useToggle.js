import { useCallback, useRef, useState } from 'react';

/**
 * A boolean flag stored in a ref (for synchronous reads) that also triggers
 * a re-render on update (for JSX). Returns [value, setValue, ref].
 *
 * `ref.current` is the source of truth; `value` is a snapshot from the last
 * render. Both are always identical between renders because `setValue` writes
 * the ref and then forces a render.
 */
export function useToggle(initial = false) {
  const ref = useRef(initial);
  const [, force] = useState(0);

  const set = useCallback((next) => {
    if (ref.current === next) return;
    ref.current = next;
    force((n) => n + 1);
  }, []);

  return [ref.current, set, ref];
}