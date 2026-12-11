import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { EllipsisVertical } from "lucide-react";
import { useOutsideClick } from "../../hooks/useOutsideClick";

// x: distance from the right edge; y: top when the list opens below the toggle; above: the toggle's top
type Position = { x: number; y: number; above: number };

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
      above: rect.y,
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
  const isOpen = openId === id && !!position;
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);

  // open below the toggle; when that would run past the bottom of the window, open above it instead.
  // It also stays inside the window sideways.
  useLayoutEffect(() => {
    if (!isOpen || !ref.current) return setPlace(null);
    const { offsetHeight: height, offsetWidth: width } = ref.current;
    const margin = 8;
    setPlace({
      top: position!.y + height <= window.innerHeight - margin
        ? position!.y
        : Math.max(margin, position!.above - margin - height),
      right: Math.max(margin, Math.min(position!.x, window.innerWidth - width - margin)),
    });
  }, [isOpen, position, ref]);

  // the list is fixed to the window: close it when the page scrolls or resizes, so it never floats away from its row
  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen, close]);

  if (!isOpen) return null;

  return createPortal(
    <ul
      className="ui-menu__list"
      ref={ref}
      // hidden for the first paint, until its height is known
      style={place ? { right: place.right, top: place.top } : { right: position!.x, top: position!.y, visibility: "hidden" }}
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
