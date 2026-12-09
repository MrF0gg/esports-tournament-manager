import { Filter, Search, SortBy, TableOperations } from "../ui/TableOperations";
import { catalogs, type CatalogName } from "./catalogConfig";

function CatalogTableOperations({ name, admin }: { name: CatalogName; admin: boolean }) {
  const view = admin ? catalogs[name].admin : catalogs[name].public;
  return (
    <TableOperations>
      <Search field="search" placeholder={`Search ${catalogs[name].title.toLowerCase()}`} />
      {view.filter && <Filter filterField={view.filter.field} options={view.filter.options} />}
      <SortBy options={view.sortOptions} />
    </TableOperations>
  );
}

export default CatalogTableOperations;
