import { UserPlus } from "lucide-react";
import Table from "../ui/Table";
import Menus from "../ui/Menus";
import Modal from "../ui/Modal";
import FormModal from "../ui/FormModal";
import { Pagination } from "../ui/TableOperations";
import UserRow from "./UserRow";
import { api } from "../../lib/apiClient";
import { Loading, Notice } from "../../lib/pageKit";
import { useTableQuery } from "../../hooks/useTableQuery";

function UserTable() {
  const { isLoading, error, rows: users, count, pageSize, reload } = useTableQuery("/admin/users", {
    defaultSort: "username-asc",
    params: { search: "username_like", role: "role", banned: "banned" },
  });

  if (isLoading && !users.length) return <Loading />;
  if (error) return <Notice error>{error}</Notice>;

  return (
    <>
      <Modal>
        <div>
          <Modal.Open opens="admin">
            <button type="button" className="pg-btn pg-btn--primary"><UserPlus size={16} /> Add administrator</button>
          </Modal.Open>
        </div>
        <Modal.Window name="admin">
          <FormModal title="Add an administrator" intro="Administrators can only be created here; the sign-up page makes players and organizers."
            submitLabel="Create admin"
            fields={[
              { name: "username", label: "Username (3-50 letters, digits, _ . -)", required: true, minLength: 3 },
              { name: "email", label: "Email", type: "email", required: true },
              { name: "password", label: "Password (at least 8 characters)", type: "password", required: true, minLength: 8 },
            ]}
            onSubmit={async (values) => { await api.post("/admin/admins", values); reload(); }} />
        </Modal.Window>
      </Modal>

      <Menus>
        <Table columns="1.4fr 2.2fr 1fr 1fr 1fr 3.2rem">
          <Table.Header>
            <div>Username</div>
            <div>Email</div>
            <div>Role</div>
            <div>Joined</div>
            <div>Status</div>
            <div></div>
          </Table.Header>
          <Table.Body data={users} empty="No accounts match these filters."
            render={(user) => <UserRow key={user.username} user={user} onChange={reload} />} />
          <Table.Footer>
            <Pagination count={count} pageSize={pageSize} />
          </Table.Footer>
        </Table>
      </Menus>
    </>
  );
}

export default UserTable;
