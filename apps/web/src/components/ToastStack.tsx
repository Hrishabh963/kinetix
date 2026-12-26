"use client";

import { CheckCircle2, Sparkles, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "default" | "success" | "celebrate";
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-6 inset-x-0 z-50 flex flex-col items-center gap-2 pointer-events-none px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-in pointer-events-auto flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-xs font-semibold backdrop-blur-xl shadow-2xl border ${
            toast.tone === "celebrate"
              ? "bg-gradient-to-r from-violet-900/95 via-fuchsia-900/90 to-sky-900/95 border-fuchsia-400/45 text-white"
              : toast.tone === "success"
                ? "bg-emerald-950/90 border-emerald-400/35 text-emerald-100"
                : "bg-[#141724]/95 border-white/15 text-zinc-100"
          }`}
        >
          {toast.tone === "celebrate" ? (
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                onDismiss(toast.id);
              }}
              className="ml-1 rounded-lg bg-white/15 hover:bg-white/25 px-2 py-0.5 text-[11px] font-bold text-violet-200 transition cursor-pointer"
            >
              {toast.undoLabel ?? "Undo"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="ml-1 text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
