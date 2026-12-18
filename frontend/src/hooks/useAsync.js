import { useCallback, useEffect, useRef, useState } from 'react';

// Loads data and reports { data, error, loading, reload }. Old data stays on
// screen while new data loads, and late answers to old questions are ignored.
export const useAsync = (load, deps) => {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    return load()
      .then((data) => id === latest.current && setState({ data, error: null, loading: false }))
      .catch((error) => id === latest.current && setState((s) => ({ ...s, error, loading: false })));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const counter = latest;
    run();
    return () => {
      counter.current++;
    };
  }, [run]);

  return { ...state, reload: run };
};
