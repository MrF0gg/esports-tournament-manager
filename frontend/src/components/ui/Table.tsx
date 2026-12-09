import { createContext, useContext, type ReactNode } from "react";

// The grid columns are set once on <Table> and shared by the header and every row
const TableContext = createContext<{ columns: string }>({ columns: "1fr" });

function Table({
  columns,
  children,
}: {
  columns: string;
  children: ReactNode;
}) {
  return (
    <TableContext.Provider value={{ columns }}>
      <div className="ui-table" role="table">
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
