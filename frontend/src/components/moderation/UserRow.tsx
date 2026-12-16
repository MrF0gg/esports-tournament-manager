import { Ban, KeyRound } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import FormModal from "../ui/FormModal";
import { api } from "../../lib/apiClient";
import { Pill, enc, fmtDay } from "../../lib/pageKit";
import { banFields, toBanBody } from "./banForm";

function UserRow({ user, onChange }: { user: any; onChange: () => void }) {
  const { username, email, role, date_created: joined, banned, deleted } = user;

  return (
    <Table.Row>
      <div className="ui-cell--name">{username}</div>
      <div className="ui-cell--muted">{email}</div>
      <div><Pill tone={role === "admin" ? "info" : undefined}>{role}</Pill></div>
      <div>{fmtDay(joined)}</div>
      <div>{deleted ? <Pill>Deleted</Pill> : banned ? <Pill tone="bad">Banned</Pill> : <Pill tone="ok">Active</Pill>}</div>

      {deleted ? <div /> : <Modal>
        <Menus.Menu>
          <Menus.Toggle id={username} />
          <Menus.List id={username}>
            <Modal.Open opens="password">
              <Menus.Button icon={<KeyRound size={16} />}>Reset password</Menus.Button>
            </Modal.Open>
            {role === "player" && !banned && (
              <Modal.Open opens="ban">
                <Menus.Button icon={<Ban size={16} />}>Ban player</Menus.Button>
              </Modal.Open>
            )}
          </Menus.List>

          <Modal.Window name="password">
            <FormModal title={`Reset ${username}'s password`} intro="The new password signs the user out of their open sessions."
              fields={[{ name: "password", label: "New password (at least 8 characters)", type: "password", minLength: 8, required: true }]}
              submitLabel="Reset password"
              onSubmit={async (values) => {
                await api.put(`/admin/users/${enc(username)}`, { password: values.password });
                onChange();
              }} />
          </Modal.Window>

          <Modal.Window name="ban">
            <FormModal title={`Ban ${username}`} intro="A banned player cannot log in and is taken out of the lineups of matches during the ban."
              fields={banFields(false)} initial={banFields(false).reduce((o, f) => ({ ...o, [f.name]: (f as any).initial }), {})}
              submitLabel="Ban player"
              onSubmit={async (values) => { await api.post("/admin/ban", toBanBody({ ...values, username })); onChange(); }} />
          </Modal.Window>
        </Menus.Menu>
      </Modal>}
    </Table.Row>
  );
}

export default UserRow;
