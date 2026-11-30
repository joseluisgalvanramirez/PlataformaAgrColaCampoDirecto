import React, { useCallback } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import type { ReactNode } from "react";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}

/** Diálogo de confirmación accesible para acciones destructivas. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive = false,
  loading = false,
}: ConfirmDialogProps) {
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        onClose();
      }
      if (event.key === "Enter") {
        onConfirm();
      }
    },
    [onClose, onConfirm],
  );

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        onKeyDown={handleKeyDown}
        role="presentation"
      />
      <div
        className="fixed inset-0 z-50 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="bg-white rounded-xl shadow-2xl border border-gray-200 max-w-md w-full mx-4 p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-description"
          onKeyDown={handleKeyDown}
          tabIndex={-1}
        >
          <h2 id="confirm-dialog-title" className="text-lg font-semibold text-gray-900 mb-2">
            {title}
          </h2>
          {description && (
            <p id="confirm-dialog-description" className="text-sm text-gray-600 mb-6">
              {description}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              <Icon name="x" size={16} /> {cancelLabel}
            </Button>
            <Button
              variant={destructive ? "danger" : "primary"}
              onClick={() => {
                onClose();
                onConfirm();
              }}
              disabled={loading}
              icon={loading ? "clock" : undefined}
            >
              {loading ? "Procesando..." : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
