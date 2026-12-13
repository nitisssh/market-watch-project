import { useEffect, useState, type RefObject } from 'react';

const OVERSCAN = 8;
const VIRTUALIZE_FROM = 60;

interface Range {
  start: number;
  end: number;
}

export function useVirtualRows(scrollRef: RefObject<HTMLElement>, count: number, rowHeight: number): Range {
  const enabled = count > VIRTUALIZE_FROM;
  const [range, setRange] = useState<Range>({ start: 0, end: Math.min(count, VIRTUALIZE_FROM) });

  useEffect(() => {
    const el = scrollRef.current;
    if (!enabled || !el) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const start = Math.max(0, Math.floor(el.scrollTop / rowHeight) - OVERSCAN);
      const end = Math.min(count, Math.ceil((el.scrollTop + el.clientHeight) / rowHeight) + OVERSCAN);
      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    el.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [scrollRef, enabled, count, rowHeight]);

  return enabled ? { start: Math.min(range.start, count), end: Math.min(range.end, count) } : { start: 0, end: count };
}
