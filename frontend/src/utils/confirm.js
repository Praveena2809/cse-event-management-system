// Promise-based replacement for window.confirm():
//   if (!(await confirmDialog("Delete this?", { tone: "danger" }))) return;
// The styled dialog is rendered by <ConfirmHost/> (mounted once in App.jsx).
let handler = null;

export const setConfirmHandler = (fn) => {
  handler = fn;
};

export function confirmDialog(message, { title = "Confirm action", confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "primary" } = {}) {
  if (!handler) return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => handler({ message, title, confirmLabel, cancelLabel, tone, resolve }));
}
