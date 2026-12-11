import { Ban } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import FormModal from "../ui/FormModal";
import { Pagination } from "../ui/TableOperations";
import BanRow from "./BanRow";
import { banFields, toBanBody } from "./banForm";
import { api } from "../../lib/apiClient";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

function BanTable() {
  const { isLoading, error, rows: bans, count, pageSize, reload } = useTableQuery("/admin/bans", {
    defaultSort: "startDate-desc",
    params: { search: "username_like", state: "state" },
  });
  const fields = banFields(true);

  if (isLoading && !bans.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <>
      <Modal>
        <div>
          <Modal.Open opens="ban">
            <button type="button" className="pg-btn pg-btn--danger"><Ban size={16} /> Ban a player</button>
          </Modal.Open>
        </div>
        <Modal.Window name="ban">
          <FormModal title="Ban or suspend a player" intro="A banned player cannot log in and is taken out of the lineups of matches during the ban."
            fields={fields} initial={fields.reduce((o, f) => ({ ...o, [f.name]: f.initial }), {})} submitLabel="Ban player"
            onSubmit={async (values) => { await api.post("/admin/ban", toBanBody(values)); reload(); }} />
        </Modal.Window>
      </Modal>

      <Menus>
        <Table columns="1.4fr 1.6fr 1.6fr 1.1fr 1fr 3.2rem">
          <Table.Header>
            <div>Player</div>
            <div>From</div>
            <div>Until</div>
            <div>By</div>
            <div>State</div>
            <div></div>
          </Table.Header>
          <Table.Body data={bans} empty="No bans match these filters."
            render={(ban) => <BanRow key={`${ban.username}-${ban.startDate}`} ban={ban} onChange={reload} />} />
          <Table.Footer>
            <Pagination count={count} pageSize={pageSize} />
          </Table.Footer>
        </Table>
      </Menus>
    </>
  );
}

export default BanTable;
