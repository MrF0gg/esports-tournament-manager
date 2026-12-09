import {
  createContext,
  useContext,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { EllipsisVertical } from "lucide-react";
import { useOutsideClick } from "../../hooks/useOutsideClick";

type Position = { x: number; y: number };

const MenusContext = createContext<{
  openId: string | number;
  open: (id: string | number) => void;
  close: () => void;
  position: Position | null;
  setPosition: (p: Position) => void;
}>(null!);

function Menus({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | number>("");
  const [position, setPosition] = useState<Position | null>(null);
  const close = () => setOpenId("");
  const open = setOpenId;

  return (
    <MenusContext.Provider
      value={{ openId, open, close, position, setPosition }}
    >
      {children}
    </MenusContext.Provider>
  );
}

function Menu({ children }: { children: ReactNode }) {
  return <div className="ui-menu">{children}</div>;
}

function Toggle({ id }: { id: string | number }) {
  const { openId, open, close, setPosition } = useContext(MenusContext);

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setPosition({
      x: window.innerWidth - rect.width - rect.x,
      y: rect.y + rect.height + 8,
    });
    openId === "" || openId !== id ? open(id) : close();
  }

  return (
    <button
      type="button"
      className="ui-menu__toggle"
      onClick={handleClick}
      aria-label="Actions"
    >
      <EllipsisVertical size={20} aria-hidden="true" />
    </button>
  );
}

function List({ id, children }: { id: string | number; children: ReactNode }) {
  const { openId, position, close } = useContext(MenusContext);
  const ref = useOutsideClick<HTMLUListElement>(close, false);

  if (openId !== id || !position) return null;

  return createPortal(
    <ul
      className="ui-menu__list"
      ref={ref}
      style={{ right: position.x, top: position.y }}
    >
      {children}
    </ul>,
    document.body,
  );
}

function Button({
  children,
  icon,
  onClick,
  disabled,
}: {
  children: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const { close } = useContext(MenusContext);

  function handleClick() {
    onClick?.();
    close();
  }

  return (
    <li>
      <button
        type="button"
        className="ui-menu__button"
        onClick={handleClick}
        disabled={disabled}
      >
        {icon}
        <span>{children}</span>
      </button>
    </li>
  );
}

Menus.Menu = Menu;
Menus.Toggle = Toggle;
Menus.List = List;
Menus.Button = Button;

export default Menus;
