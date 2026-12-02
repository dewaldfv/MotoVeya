import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays } from 'lucide-react';
import BottomSheet from '@/components/BottomSheet';
import { Calendar } from '@/components/ui/calendar';

const pad = (n) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 15, 30, 45];

function parseValue(value, withTime) {
  if (!value) return null;
  const [datePart, timePart] = String(value).split('T');
  const [y, m, d] = (datePart || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  if (withTime && timePart) {
    const [h, min] = timePart.split(':').map(Number);
    date.setHours(Number.isFinite(h) ? h : 0, Number.isFinite(min) ? min : 0, 0, 0);
  } else {
    date.setHours(0, 0, 0, 0);
  }
  return date;
}

function formatValue(date, withTime) {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return withTime ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
}

/**
 * Touch-friendly replacement for <input type="date"> and
 * <input type="datetime-local">. Emits the exact same string formats
 * (YYYY-MM-DD or YYYY-MM-DDTHH:mm) so callers keep their state and payloads.
 *
 * `inline` renders the picker as an expandable panel instead of a BottomSheet,
 * for use inside a Dialog where an overlay would dismiss the dialog.
 */
export default function DateTimePickerSheet({ value, onChange, label = 'Date', withTime = false, ariaLabel, inline = false }) {
  const [open, setOpen] = useState(false);
  const selected = parseValue(value, withTime);
  const display = selected
    ? selected.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) +
      (withTime ? ` · ${pad(selected.getHours())}:${pad(selected.getMinutes())}` : '')
    : 'Select date';

  const emit = (date) => onChange(formatValue(date, withTime));

  const handleDay = (day) => {
    if (!day) return;
    const next = new Date(day);
    next.setHours(selected ? selected.getHours() : 8, selected ? selected.getMinutes() : 0, 0, 0);
    emit(next);
  };

  const handleHour = (hour) => {
    const next = new Date(selected || new Date());
    next.setHours(hour);
    emit(next);
  };

  const handleMinute = (minute) => {
    const next = new Date(selected || new Date());
    next.setMinutes(minute);
    emit(next);
  };

  const picker = (
    <div className={inline ? 'mt-2 rounded-xl border border-border bg-card p-3' : ''}>
      <div className="flex justify-center">
        <Calendar
          mode="single"
          selected={selected || undefined}
          onSelect={handleDay}
          defaultMonth={selected || new Date()}
        />
      </div>

      {withTime && (
        <div className="mt-3 space-y-3">
          <p className="text-sm font-semibold">Time</p>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 no-scrollbar">
            {HOURS.map((hour) => {
              const active = selected ? selected.getHours() === hour : false;
              return (
                <button
                  key={hour}
                  type="button"
                  onClick={() => handleHour(hour)}
                  aria-label={`${pad(hour)} hours`}
                  aria-pressed={active}
                  className={`glove-target shrink-0 rounded-xl px-3 text-sm font-semibold ${active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}
                >
                  {pad(hour)}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {MINUTES.map((minute) => {
              const active = selected ? selected.getMinutes() === minute : false;
              return (
                <button
                  key={minute}
                  type="button"
                  onClick={() => handleMinute(minute)}
                  aria-label={`${pad(minute)} minutes`}
                  aria-pressed={active}
                  className={`glove-target rounded-xl px-3 text-sm font-semibold ${active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}
                >
                  :{pad(minute)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(false)}
        className="glove-target mt-4 w-full rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground active:scale-[0.99]"
      >
        Done
      </button>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={ariaLabel || `${label}: ${display}`}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-input bg-transparent px-3 text-left text-sm"
      >
        <span className={selected ? '' : 'text-muted-foreground'}>{display}</span>
        <CalendarDays size={16} className="shrink-0 text-muted-foreground" />
      </button>

      {inline ? (
        open && picker
      ) : createPortal(
        <div style={{ pointerEvents: 'auto' }}>
          <BottomSheet open={open} onClose={() => setOpen(false)} title={label}>
            {picker}
          </BottomSheet>
        </div>,
        document.body
      )}
    </>
  );
}