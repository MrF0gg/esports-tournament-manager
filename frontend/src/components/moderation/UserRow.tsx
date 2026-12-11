import { Ban, Pencil, Trash2 } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import ConfirmAction from "../ui/ConfirmAction";
import FormModal from "../ui/FormModal";
import { api } from "../../lib/apiClient";
import { Pill, enc, fmtDay } from "../../lib/pageKit";
import { banFields, toBanBody } from "./banForm";

function UserRow({ user, onChange }: { user: any; onChange: () => void }) {
  const { username, email, role, date_created: joined, banned } = user;

  return (
    <Table.Row>
      <div className="ui-cell--name">{username}</div>
      <div className="ui-cell--muted">{email}</div>
      <div><Pill tone={role === "admin" ? "info" : undefined}>{role}</Pill></div>
      <div>{fmtDay(joined)}</div>
      <div>{banned ? <Pill tone="bad">Banned</Pill> : <Pill tone="ok">Active</Pill>}</div>

      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={username} />
          <Menus.List id={username}>
            <Modal.Open opens="edit">
              <Menus.Button icon={<Pencil size={16} />}>Edit email or password</Menus.Button>
            </Modal.Open>
            {role === "player" && !banned && (
              <Modal.Open opens="ban">
                <Menus.Button icon={<Ban size={16} />}>Ban player</Menus.Button>
              </Modal.Open>
            )}
            <Modal.Open opens="delete">
              <Menus.Button icon={<Trash2 size={16} />}>Delete account</Menus.Button>
            </Modal.Open>
          </Menus.List>

          <Modal.Window name="edit">
            <FormModal title={`Edit ${username}`} intro="Leave a field empty to keep it. A new password signs the user out."
              fields={[
                { name: "email", label: "New email", type: "email" },
                { name: "password", label: "New password (at least 8 characters)", type: "password", minLength: 8 },
              ]}
              onSubmit={async (values) => {
                if (!values.email && !values.password) throw new Error("Fill in a new email or a new password.");
                await api.put(`/admin/users/${enc(username)}`, values);
                onChange();
              }} />
          </Modal.Window>

          <Modal.Window name="ban">
            <FormModal title={`Ban ${username}`} intro="A banned player cannot log in and is taken out of the lineups of matches during the ban."
              fields={banFields(false)} initial={banFields(false).reduce((o, f) => ({ ...o, [f.name]: (f as any).initial }), {})}
              submitLabel="Ban player"
              onSubmit={async (values) => { await api.post("/admin/ban", toBanBody({ ...values, username })); onChange(); }} />
          </Modal.Window>

          <Modal.Window name="delete">
            <ConfirmAction title={`Delete ${username}`} confirmLabel="Delete" danger
              onConfirm={async () => { await api.del(`/admin/users/${enc(username)}`); onChange(); }}>
              This cannot be undone. Accounts with tournament or match history cannot be deleted.
            </ConfirmAction>
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default UserRow;
