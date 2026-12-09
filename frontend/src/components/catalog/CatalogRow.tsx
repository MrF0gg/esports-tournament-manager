import { Pencil, Trash2 } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import FormModal, { type FormField } from "../ui/FormModal";
import { api } from "../../lib/apiClient";
import { enc } from "../../lib/pageKit";
import { catalogs, type CatalogName } from "./catalogConfig";

function CatalogRow({ name, item, admin, fields, onChange }: {
  name: CatalogName; item: any; admin: boolean; fields: FormField[]; onChange: () => void;
}) {
  const config = catalogs[name];
  const view = admin ? config.admin : config.public;
  const cells = view.cells(item);

  if (!admin) {
    return <Table.Row>{cells.map((c, i) => <div key={i}>{c ?? "-"}</div>)}</Table.Row>;
  }

  const { idField, nameField } = config.admin;
  const id = item[idField];
  const label = item[nameField];

  async function save(values: Record<string, any>) {
    // only the fields that changed are sent
    const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => String(item[k] ?? "") !== String(v)));
    if (Object.keys(changed).length) await api.put(`/admin/${name}/${enc(id)}`, changed);
    onChange();
  }

  return (
    <Table.Row>
      {cells.map((c, i) => <div key={i}>{c ?? "-"}</div>)}

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={id} />
          <Menus.List id={id}>
            <Modal.Open opens="edit">
              <Menus.Button icon={<Pencil size={16} />}>Edit</Menus.Button>
            </Modal.Open>
            <Modal.Open opens="delete">
              <Menus.Button icon={<Trash2 size={16} />}>Delete</Menus.Button>
            </Modal.Open>
          </Menus.List>

          <Modal.Window name="edit">
            <FormModal title={`Edit ${label}`} fields={fields.map((f) => ({ ...f, required: false }))} initial={item} onSubmit={save} />
          </Modal.Window>

          <Modal.Window name="delete">
            <ConfirmAction title={`Delete ${label}`} confirmLabel="Delete" danger
              onConfirm={async () => { await api.del(`/admin/${name}/${enc(id)}`); onChange(); }}>
              This cannot be undone. A {config.singular} that tournaments or matches still use cannot be deleted.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default CatalogRow;
