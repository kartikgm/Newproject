import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { IconCheckCircle, IconClock, IconReceipt, IconShield } from "../components/Icons";
import StatusPopupModal from "../components/StatusPopupModal";

const PopupContext = createContext(null);

const NOOP_POPUP_CTX = {
  showPopup: () => {},
  closePopup: () => {},
  showToast: () => {},
  dismissToast: () => {},
};

const TOAST_ICONS = {
  success: IconCheckCircle,
  info: IconReceipt,
  warning: IconClock,
  error: IconShield,
};

function FloatingToast({ toast, onDismiss }) {
  const Icon = TOAST_ICONS[toast.type] || IconCheckCircle;
  const duration = toast.duration || 4500;
  return (
    <div
      className={`sfc-toast is-${toast.type || "success"}`}
      role="status"
      aria-live="polite"
    >
      <div className="sfc-toast-icon">
        <Icon size={18} />
      </div>
      <div className="flex-grow-1 min-w-0">
        {toast.title && <div className="sfc-toast-title">{toast.title}</div>}
        <div className="sfc-toast-message">{toast.message}</div>
      </div>
      <button
        type="button"
        className="sfc-toast-close"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
      >
        &times;
      </button>
      <span
        className="sfc-toast-progress"
        style={{ animationDuration: `${duration}ms` }}
      />
    </div>
  );
}

export function PopupProvider({ children }) {
  const [popup, setPopup] = useState(null);
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef({});
  const nextIdRef = useRef(1);

  const dismissToast = useCallback((id) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = "success", title, message, duration = 4500 }) => {
      if (!message) return;
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message, duration }]);
      timersRef.current[id] = setTimeout(() => {
        dismissToast(id);
      }, duration);
    },
    [dismissToast]
  );

  const showPopup = useCallback((config) => {
    setPopup(config);
  }, []);

  const closePopup = useCallback(() => {
    setPopup(null);
  }, []);

  const contextValue = useMemo(
    () => ({ showPopup, closePopup, showToast, dismissToast }),
    [showPopup, closePopup, showToast, dismissToast]
  );

  return (
    <PopupContext.Provider value={contextValue}>
      {children}

      {toasts.length > 0 && !popup && (
        <div className="sfc-toast-stack" aria-label="Notifications">
          {toasts.map((toast) => (
            <FloatingToast key={toast.id} toast={toast} onDismiss={dismissToast} />
          ))}
        </div>
      )}

      <StatusPopupModal popup={popup} onClose={closePopup} />
    </PopupContext.Provider>
  );
}

export function usePopup() {
  return useContext(PopupContext) || NOOP_POPUP_CTX;
}
