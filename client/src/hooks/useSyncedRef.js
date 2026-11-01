import { useCallback, useRef, useState } from 'react';

export function useSyncedRef(initial) {
  const ref = useRef(initial);
  const [value, setValueState] = useState(initial);

  const setValue = useCallback((next) => {
    ref.current = next;
    setValueState(next);
  }, []);

  return [value, setValue, ref];
}