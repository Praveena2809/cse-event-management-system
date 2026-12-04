import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";

// Accessible modal (focus trap, Esc, scroll lock via Headless UI) in a retro window frame.
export default function Modal({ open, onClose, title, children, footer, size = "md" }) {
  const width = size === "lg" ? "max-w-3xl" : size === "sm" ? "max-w-md" : "max-w-xl";
  return (
    <Dialog open={open} onClose={onClose} className="relative z-[90]">
      <DialogBackdrop className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-[2px] animate-fade-in" />
      <div className="fixed inset-0 flex items-end justify-center p-3 sm:items-center sm:p-6">
        <DialogPanel className={`win animate-pop-in flex max-h-[90vh] w-full ${width} flex-col`}>
          <div className="win-bar">
            <DialogTitle as="span" className="truncate">
              {title}
            </DialogTitle>
            <button type="button" onClick={onClose} className="win-ctrl hover:bg-accent hover:text-accent-ink" aria-label="Close dialog">
              ×
            </button>
          </div>
          <div className="overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line p-4">{footer}</div>}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
