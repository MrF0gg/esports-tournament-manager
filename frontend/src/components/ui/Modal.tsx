import {
  cloneElement,
  createContext,
  useContext,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useOutsideClick } from "../../hooks/useOutsideClick";

const ModalContext = createContext<{
  openName: string;
  open: (name: string) => void;
  close: () => void;
}>(null!);

function Modal({ children }: { children: ReactNode }) {
  const [openName, setOpenName] = useState("");
  const close = () => setOpenName("");
  const open = setOpenName;

  return (
    <ModalContext.Provider value={{ openName, open, close }}>
      {children}
    </ModalContext.Provider>
  );
}

function Open({
  opens,
  children,
}: {
  opens: string;
  children: ReactElement<any>;
}) {
  const { open } = useContext(ModalContext);
  return cloneElement(children, { onClick: () => open(opens) });
}

function Window({
  name,
  children,
}: {
  name: string;
  children: ReactElement<any>;
}) {
  const { openName, close } = useContext(ModalContext);
  const ref = useOutsideClick<HTMLDivElement>(close);

  if (name !== openName) return null;

  return createPortal(
    <div className="ui-modal__overlay">
      <div className="ui-modal" ref={ref} role="dialog" aria-modal="true">
        <button
          type="button"
          className="ui-modal__close"
          onClick={close}
          aria-label="Close"
        >
          <X size={22} aria-hidden="true" />
        </button>
        <div>{cloneElement(children, { onCloseModal: close })}</div>
      </div>
    </div>,
    document.body,
  );
}

Modal.Open = Open;
Modal.Window = Window;

export default Modal;
