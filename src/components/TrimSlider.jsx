import { useRef, useState } from 'react';

/**
 * Touch-friendly replacement for <input type="range">. Emits the same numeric
 * value on change (snapped to `step`) so callers keep their existing state.
 */
export default function TrimSlider({ min = 0, max = 0, step = 0.1, value = 0, onChange, ariaLabel = 'Slider' }) {
  const trackRef = useRef(null);
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const span = Math.max(0, max - min);
  const percent = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  const commit = (clientX) => {
    const track = trackRef.current;
    if (!track || span <= 0) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const raw = min + ratio * span;
    const snapped = Math.round(raw / step) * step;
    onChange(Math.min(max, Math.max(min, Number(snapped.toFixed(2)))));
  };

  const handleKey = (event) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp'
      ? step
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
        ? -step
        : 0;
    if (!delta) return;
    event.preventDefault();
    onChange(Math.min(max, Math.max(min, Number((value + delta).toFixed(2)))));
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={(e) => {
        draggingRef.current = true;
        setDragging(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        commit(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        commit(e.clientX);
      }}
      onPointerUp={() => { draggingRef.current = false; setDragging(false); }}
      onPointerCancel={() => { draggingRef.current = false; setDragging(false); }}
      onKeyDown={handleKey}
      className="relative flex h-11 w-full touch-none select-none items-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="h-1.5 w-full rounded-full bg-secondary" />
      <div className="absolute left-0 h-1.5 rounded-full bg-primary" style={{ width: `${percent}%` }} />
      <div
        className={`absolute h-5 w-5 -translate-x-1/2 rounded-full bg-primary shadow transition-transform ${dragging ? 'scale-125' : ''}`}
        style={{ left: `${percent}%` }}
      />
    </div>
  );
}