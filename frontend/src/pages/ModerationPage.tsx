// Moderation & Bans (admin): all accounts, bans and suspensions, and new administrators
import { Page, Panel, Tabs, useTab } from "../lib/pageKit";
import UserTable from "../components/moderation/UserTable";
import UserTableOperations from "../components/moderation/UserTableOperations";
import BanTable from "../components/moderation/BanTable";
import BanTableOperations from "../components/moderation/BanTableOperations";

type Tab = "users" | "bans";

export default function ModerationPage() {
  const tabs = [
    { id: "users" as Tab, label: "Accounts" },
    { id: "bans" as Tab, label: "Bans" },
  ];
  const [tab, setTab] = useTab(tabs);
  return (
    <Page title="Moderation & Bans" intro="Manage every account, ban or suspend players who break the rules, and add administrators.">
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === "users" && (
        <Panel title="All accounts" desc="Players, organizers and administrators. Use the menu on a row to reset a password or ban a player.">
          <UserTableOperations />
          <UserTable />
        </Panel>
      )}
      {tab === "bans" && (
        <Panel title="Bans" desc="A banned player cannot log in and is removed from upcoming match lineups.">
          <BanTableOperations />
          <BanTable />
        </Panel>
      )}
    </Page>
  );
}
