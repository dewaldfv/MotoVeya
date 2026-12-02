import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import BottomSheet from '@/components/BottomSheet';
import { Checkbox } from '@/components/ui/checkbox';

/**
 * Multi-select list of checkboxes inside the existing BottomSheet.
 * Replaces raw <input type="checkbox"> lists on small screens while keeping
 * the caller's array state and payload untouched.
 *
 * `inline` renders the list as an expandable panel instead of a BottomSheet,
 * for use inside a Dialog where an overlay would dismiss the dialog.
 *
 * options: [{ value, label }]
 */
export default function CheckboxGroupSheet({ label, options = [], value = [], onChange, emptyText = 'Nothing available', inline = false }) {
  const [open, setOpen] = useState(false);
  const selected = value || [];
  const summary = selected.length ? `${selected.length} selected` : 'None selected';

  const toggle = (optionValue) => {
    const next = selected.includes(optionValue)
      ? selected.filter((v) => v !== optionValue)
      : [...selected, optionValue];
    onChange(next);
  };

  const list = options.length === 0 ? (
    <p className="text-sm text-muted-foreground">{emptyText}</p>
  ) : (
    <div className="space-y-1">
      {options.map((option) => {
        const active = selected.includes(option.value);
        return (
          <label
            key={String(option.value)}
            className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3 text-base ${active ? 'bg-primary/10 text-primary' : 'active:bg-secondary'}`}
          >
            <Checkbox checked={active} onCheckedChange={() => toggle(option.value)} aria-label={option.label} />
            <span className="flex-1">{option.label}</span>
            {active && <Check size={18} className="text-primary" />}
          </label>
        );
      })}
    </div>
  );

  const panel = (
    <div className={inline ? 'mt-2 rounded-xl border border-border bg-card p-3' : ''}>
      {list}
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
        aria-label={`${label}: ${summary}`}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-input bg-transparent px-3 text-left text-sm"
      >
        <span className={selected.length ? '' : 'text-muted-foreground'}>{summary}</span>
        <ChevronDown size={16} className="shrink-0 text-muted-foreground" />
      </button>

      {inline ? (
        open && panel
      ) : createPortal(
        <div style={{ pointerEvents: 'auto' }}>
          <BottomSheet open={open} onClose={() => setOpen(false)} title={label}>
            {panel}
          </BottomSheet>
        </div>,
        document.body
      )}
    </>
  );
}