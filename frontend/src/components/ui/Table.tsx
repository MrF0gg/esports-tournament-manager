import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react";

// The grid columns are set once on <Table> and shared by the header and every row.
// On narrow screens each row is shown as a card: every cell gets its column title as data-label.
const TableContext = createContext<{ columns: string }>({ columns: "1fr" });

function Table({
  columns,
  children,
}: {
  columns: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const table = ref.current;
    if (!table) return;
    const label = () => {
      const titles = [...table.querySelectorAll(":scope > .ui-table__header > *")].map((h) => h.textContent?.trim() ?? "");
      table.querySelectorAll(":scope > .ui-table__body > .ui-table__row").forEach((row) =>
        [...row.children].forEach((cell, i) => {
          if (titles[i]) cell.setAttribute("data-label", titles[i]);
          else cell.removeAttribute("data-label");
        }));
    };
    label();
    const watch = new MutationObserver(label);
    watch.observe(table, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return (
    <TableContext.Provider value={{ columns }}>
      <div className="ui-table" role="table" ref={ref}>
        {children}
      </div>
    </TableContext.Provider>
  );
}

function Header({ children }: { children: ReactNode }) {
  const { columns } = useContext(TableContext);
  return (
    <header
      className="ui-table__header"
      role="row"
      style={{ gridTemplateColumns: columns }}
    >
      {children}
    </header>
  );
}

function Row({ children }: { children: ReactNode }) {
  const { columns } = useContext(TableContext);
  return (
    <div
      className="ui-table__row"
      role="row"
      style={{ gridTemplateColumns: columns }}
    >
      {children}
    </div>
  );
}

function Body<T>({
  data,
  render,
  empty = "No data to show at the moment.",
}: {
  data: T[];
  render: (item: T) => ReactNode;
  empty?: ReactNode;
}) {
  if (!data.length) return <p className="ui-table__empty">{empty}</p>;
  return <section className="ui-table__body">{data.map(render)}</section>;
}

function Footer({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <footer className="ui-table__footer">{children}</footer>;
}

Table.Header = Header;
Table.Body = Body;
Table.Row = Row;
Table.Footer = Footer;

export default Table;
