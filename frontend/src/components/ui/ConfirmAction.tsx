import { useState, type ReactNode } from "react";

/** Confirmation inside a Modal.Window. Shows the server's message if the action is refused. */
function ConfirmAction({
  title,
  children,
  confirmLabel = "Confirm",
  danger,
  onConfirm,
  onCloseModal,
}: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
  onCloseModal?: () => void;
}) {
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState("");

  async function handleConfirm() {
    setIsWorking(true);
    setError("");
    try {
      await onConfirm();
      onCloseModal?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <div className="ui-confirm">
      <h3>{title}</h3>
      <div className="ui-confirm__text">{children}</div>
      {error && (
        <p className="ui-confirm__error" role="alert">
          {error}
        </p>
      )}
      <div className="ui-confirm__actions">
        <button
          type="button"
          className="pg-btn pg-btn--ghost"
          disabled={isWorking}
          onClick={onCloseModal}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`pg-btn ${danger ? "pg-btn--danger" : "pg-btn--primary"}`}
          disabled={isWorking}
          onClick={handleConfirm}
        >
          {isWorking ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </div>
  );
}

export default ConfirmAction;
