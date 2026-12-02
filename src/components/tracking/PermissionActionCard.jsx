import { AlertTriangle } from 'lucide-react';

export default function PermissionActionCard({ title, actionLabel, onAction, busy, children }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
      <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-500" />
      <div>
        <p className="text-sm font-bold text-amber-600 dark:text-amber-400">{title}</p>
        <div className="mt-0.5 text-xs text-muted-foreground">{children}</div>
        <button
          onClick={onAction}
          disabled={busy}
          className="mt-2 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-black active:scale-[0.99] disabled:opacity-60">
          {actionLabel}
        </button>
      </div>
    </div>
  );
}