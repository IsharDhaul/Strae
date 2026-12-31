import { useEffect, useRef, useState } from 'react';

/** Milliseconds since it started rolling, new every frame. Stops at `ms` and says so once. */
export function useClock(isRolling: boolean, ms: number, onEnd: () => void): number {
  const [t, setT] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    if (!isRolling) return;
    let frame = 0;
    let began: number | null = null;
    const step = (now: number) => {
      began ??= now;
      const next = Math.min(ms, now - began);
      setT(next);
      if (next < ms) frame = requestAnimationFrame(step);
      else end.current();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [isRolling, ms]);

  return t;
}
