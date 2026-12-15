import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw, Save, Trash2 } from "lucide-react";

/**
 * Reusable confirmation popup that replaces window.confirm().
 *
 * Mount <ConfirmDialogHost /> once (src/index.js), then from any handler:
 *
 *   if (!(await confirmSave(Boolean(id)))) return;     // "Yes, Save" / "Yes, Update"
 *   if (!(await confirmDelete())) return;               // "Yes, Delete"
 *   if (!(await confirmAction({ message: "..." }))) return;   // generic
 *
 * The promise resolves true (confirmed) or false (Cancel, Esc or overlay click).
 * To keep the popup open with a spinner while the API call runs, pass `onConfirm`
 * (async) instead: the promise then resolves with onConfirm's return value, and a
 * thrown error closes the popup and is rethrown to the caller.
 */

const TYPES = {
  save: {
    message: "Are you sure you want to save the details?",
    confirmText: "Yes, Save",
    Icon: Save,
    iconWrap: "bg-indigo-50 text-indigo-600",
    button: "bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-300",
  },
  update: {
    message: "Are you sure you want to update the details?",
    confirmText: "Yes, Update",
    Icon: RefreshCw,
    iconWrap: "bg-emerald-50 text-emerald-600",
    button: "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-300",
  },
  delete: {
    message: "Are you sure you want to delete this record?",
    confirmText: "Yes, Delete",
    Icon: Trash2,
    iconWrap: "bg-orange-50 text-orange-500",
    button: "bg-orange-500 hover:bg-orange-600 focus-visible:ring-orange-300",
  },
  warning: {
    message: "Are you sure you want to continue?",
    confirmText: "Yes, Continue",
    Icon: AlertTriangle,
    iconWrap: "bg-amber-50 text-amber-500",
    button: "bg-amber-500 hover:bg-amber-600 focus-visible:ring-amber-300",
  },
};

const EXIT_MS = 180;

// Set by the mounted host; null until then.
let openDialog = null;

/** Opens the popup. Options: type, message, confirmText, cancelText, onConfirm. */
export function confirmAction(options = {}) {
  if (!openDialog) {
    console.error("ConfirmDialogHost is not mounted; confirmation cancelled.");
    return Promise.resolve(false);
  }
  return openDialog(options);
}

export const confirmSave = (isUpdate = false, message) =>
  confirmAction({ type: isUpdate ? "update" : "save", message });

export const confirmDelete = (message) => confirmAction({ type: "delete", message });

export function ConfirmDialogHost() {
  const [dialog, setDialog] = useState(null); // { options, resolve }
  const [visible, setVisible] = useState(false); // drives the enter/exit transition
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dialogRef = useRef(null);
  const confirmBtnRef = useRef(null);
  const cancelBtnRef = useRef(null);

  const finish = useCallback((result, thrown) => {
    const current = dialogRef.current;
    if (!current) return;
    dialogRef.current = null;
    setVisible(false);
    // Resolve right away so the caller continues; unmount after the exit animation.
    if (thrown) current.reject(thrown);
    else current.resolve(result);
    setTimeout(() => {
      setDialog((d) => (d === current ? null : d));
      setBusy(false);
      busyRef.current = false;
    }, EXIT_MS);
  }, []);

  useEffect(() => {
    openDialog = (options) =>
      new Promise((resolve, reject) => {
        // A second popup while one is open cancels the first.
        if (dialogRef.current) dialogRef.current.resolve(false);
        const next = { options, resolve, reject };
        dialogRef.current = next;
        busyRef.current = false;
        setBusy(false);
        setDialog(next);
        requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      });
    return () => {
      openDialog = null;
    };
  }, []);

  const cancel = useCallback(() => {
    if (busyRef.current) return;
    finish(false);
  }, [finish]);

  const confirm = useCallback(async () => {
    const current = dialogRef.current;
    if (!current || busyRef.current) return; // blocks double clicks / duplicate API calls
    const { onConfirm } = current.options;
    if (!onConfirm) {
      finish(true);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      finish(await onConfirm());
    } catch (error) {
      finish(false, error);
    }
  }, [finish]);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dialog, cancel]);

  useEffect(() => {
    if (!visible) return;
    // Destructive actions start on Cancel so a stray Enter cannot delete.
    const target = dialog?.options?.type === "delete" ? cancelBtnRef : confirmBtnRef;
    target.current?.focus();
  }, [visible, dialog]);

  if (!dialog) return null;

  const { options } = dialog;
  const config = TYPES[options.type] || TYPES.warning;
  const { Icon } = config;
  const message = options.message || config.message;
  const confirmText = options.confirmText || config.confirmText;
  const cancelText = options.cancelText || "Cancel";

  return (
    <div
      className={`fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 transition-opacity duration-[180ms] ease-out ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={message}
        className={`w-full max-w-[360px] rounded-2xl bg-white px-6 pb-6 pt-7 text-center ease-out ${
          visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-2 scale-95 opacity-0"
        }`}
      >
        <div
          className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${config.iconWrap}`}
        >
          <Icon size={28} strokeWidth={1.75} />
        </div>
        <p className="mb-6 text-[14px] font-semibold leading-snug text-gray-800 break-words">
          {message}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            ref={cancelBtnRef}
            onClick={cancel}
            disabled={busy}
            className="flex-1 rounded-full border border-orange-400 bg-white px-4 py-2 text-[13px] font-semibold text-orange-500 transition-colors hover:bg-orange-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            ref={confirmBtnRef}
            onClick={confirm}
            disabled={busy}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-70 ${config.button}`}
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialogHost;
