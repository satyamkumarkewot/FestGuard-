import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => remove(id), 3800);
    },
    [remove]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none no-print">
        {toasts.map((t) => {
          const styles = {
            success: 'bg-navy-900 text-white border-emerald-500/40',
            error: 'bg-rose-950 text-rose-50 border-rose-500/40',
            warning: 'bg-amber-950 text-amber-50 border-amber-500/40',
            info: 'bg-navy-900 text-white border-blue-400/40',
          };
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'error' || t.type === 'warning'
              ? AlertTriangle
              : Info;
          const iconColor =
            t.type === 'success'
              ? 'text-emerald-400'
              : t.type === 'error'
              ? 'text-rose-400'
              : t.type === 'warning'
              ? 'text-amber-400'
              : 'text-sky-400';

          return (
            <div
              key={t.id}
              className={`pointer-events-auto animate-slide-in-right flex items-start gap-3 px-4 py-3 rounded-xl border shadow-xl ${styles[t.type] || styles.info}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
              <p className="text-sm font-medium leading-snug flex-1">{t.message}</p>
              <button
                onClick={() => remove(t.id)}
                className="text-slate-400 hover:text-white transition-colors"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
