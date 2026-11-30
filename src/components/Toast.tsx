import { useCallback, useState } from "react";
import { Icon } from "./Icon";
import type { IconName } from "../types";

export type ToastType = "success" | "error" | "warning" | "info";

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

const TOAST_ICONS: Record<ToastType, IconName> = {
  success: "check",
  error: "alert",
  warning: "clock",
  info: "alert",
};

const TOAST_COLORS: Record<ToastType, string> = {
  success: "text-green-700 bg-green-50 border-green-200",
  error: "text-red-700 bg-red-50 border-red-200",
  warning: "text-amber-700 bg-amber-50 border-amber-200",
  info: "text-blue-700 bg-blue-50 border-blue-200",
};

/** Sistema de notificaciones toast simples y accesibles. */
export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((message: string, type: ToastType = "info", duration = 5000) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, message, duration }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg border ${
            TOAST_COLORS[toast.type]
          } flex items-start gap-3 animate-in fade-in slide-in-from-right-2 duration-300`}
        >
          <Icon name={TOAST_ICONS[toast.type]} size={20} />
          <div className="text-sm leading-relaxed">{toast.message}</div>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Cerrar notificación"
            className="ml-auto text-current opacity-70 hover:opacity-100"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
    </>
  );
}

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((message: string, type: ToastType = "info", duration = 5000) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, type, message, duration }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, show, dismiss };
}

export function ToastList({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          aria-live="polite"
          className={`px-4 py-3 rounded-lg shadow-lg border ${
            TOAST_COLORS[toast.type]
          } flex items-start gap-3`}
        >
          <Icon name={TOAST_ICONS[toast.type]} size={20} />
          <div className="text-sm leading-relaxed">{toast.message}</div>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Cerrar notificación"
            className="ml-auto text-current opacity-70 hover:opacity-100"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
