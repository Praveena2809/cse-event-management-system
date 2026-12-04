import { useEffect, useState } from "react";
import Modal from "./Modal";

import { setConfirmHandler } from "../../utils/confirm";

// Renders the dialog requested through confirmDialog() (utils/confirm.js).
export function ConfirmHost() {
  const [req, setReq] = useState(null);

  useEffect(() => {
    setConfirmHandler((r) => setReq(r));
    return () => setConfirmHandler(null);
  }, []);

  const close = (result) => {
    req?.resolve(result);
    setReq(null);
  };

  const btn = req?.tone === "danger" ? "btn-danger" : req?.tone === "success" ? "btn-success" : "btn-primary";

  return (
    <Modal
      open={!!req}
      onClose={() => close(false)}
      title={req?.title || ""}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => close(false)}>
            {req?.cancelLabel}
          </button>
          <button type="button" className={`btn ${btn} btn-sm`} onClick={() => close(true)} data-autofocus>
            {req?.confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex gap-4">
        <span className="mt-1 font-pixel text-2xl leading-none text-accent-text" aria-hidden="true">!</span>
        <p className="whitespace-pre-line text-[15px] text-fg-2">{req?.message}</p>
      </div>
    </Modal>
  );
}
