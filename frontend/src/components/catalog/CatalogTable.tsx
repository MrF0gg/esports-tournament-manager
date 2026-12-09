import { Plus } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import FormModal from "../ui/FormModal";
import { Pagination } from "../ui/TableOperations";
import CatalogRow from "./CatalogRow";
import { catalogs, type CatalogName } from "./catalogConfig";
import { api } from "../../lib/apiClient";
import { Loading, Notice, useData } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

/** One global list. Admins see the admin version, with Add, Edit and Delete. */
function CatalogTable({ name, admin }: { name: CatalogName; admin: boolean }) {
  const config = catalogs[name];
  const view = admin ? config.admin : config.public;
  const { isLoading, error, rows, count, pageSize, reload } = useTableQuery(admin ? `/admin/${name}` : `/${name}`, {
    defaultSort: view.defaultSort,
    params: view.params,
  });
  const games = useData<any[]>(admin && name === "referees" ? "/games?_end=500" : null);
  const fields = admin ? config.admin.fields((games.data ?? []).map((g) => ({ value: g.name, label: g.name }))) : [];

  if (isLoading && !rows.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <>
      {admin && (
        <Modal>
          <div>
            <Modal.Open opens="add">
              <button type="button" className="pg-btn pg-btn--primary"><Plus size={16} /> Add {config.singular}</button>
            </Modal.Open>
          </div>
          <Modal.Window name="add">
            <FormModal title={`Add a ${config.singular}`} fields={fields} submitLabel="Add"
              onSubmit={async (values) => { await api.post(`/admin/${name}`, values); reload(); }} />
          </Modal.Window>
        </Modal>
      )}

      <Menus>
        <Table columns={view.columns}>
          <Table.Header>
            {view.header.map((h) => <div key={h}>{h}</div>)}
            {admin && <div></div>}
          </Table.Header>
          <Table.Body data={rows} empty={`No ${config.title.toLowerCase()} match your search.`}
            render={(item) => (
              <CatalogRow key={item.id ?? item.name} name={name} item={item} admin={admin} fields={fields} onChange={reload} />
            )} />
          <Table.Footer>
            <Pagination count={count} pageSize={pageSize} />
          </Table.Footer>
        </Table>
      </Menus>
    </>
  );
}

export default CatalogTable;
