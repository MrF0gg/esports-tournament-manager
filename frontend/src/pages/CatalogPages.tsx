// Games, Venues, Sponsors & Prizes and Referees. Everyone with access reads them; admins add, edit and delete.
import { Page, Panel, Tabs, useTab, useUser } from "../lib/pageKit";
import CatalogTable from "../components/catalog/CatalogTable";
import CatalogTableOperations from "../components/catalog/CatalogTableOperations";
import type { CatalogName } from "../components/catalog/catalogConfig";
import { MyTournamentPrizes } from "./organizerTools";

function Catalog({ name, admin, desc }: { name: CatalogName; admin: boolean; desc?: string }) {
  return (
    <Panel title={name[0].toUpperCase() + name.slice(1)} desc={desc}>
      <CatalogTableOperations name={name} admin={admin} />
      <CatalogTable name={name} admin={admin} />
    </Panel>
  );
}

type GamesTab = "games" | "referees";

export function GamesPage() {
  const admin = useUser()?.role === "Admin";
  const tabs = [{ id: "games" as GamesTab, label: "Games" }, { id: "referees" as GamesTab, label: "Referees", hidden: !admin }];
  const [tab, setTab] = useTab(tabs);
  return (
    <Page title="Games" intro={admin
      ? "The global list of games, and the referees who specialize in each one."
      : "Games tournaments can be played in, with the number of players each team fields."}>
      {admin && <Tabs tabs={tabs} active={tab} onChange={setTab} />}
      {tab === "games" && <Catalog key="games" name="games" admin={admin} />}
      {tab === "referees" && admin && <Catalog key="referees" name="referees" admin desc="Each referee runs matches of one game." />}
    </Page>
  );
}

export function VenuesPage() {
  const admin = useUser()?.role === "Admin";
  return (
    <Page title="Venues" intro="Where matches are held. A venue hosts one match at a time; all matches of a tournament are in one country.">
      <Catalog name="venues" admin={admin} />
    </Page>
  );
}

export function SponsorsPage() {
  const role = useUser()?.role;
  return (
    <Page title="Sponsors & Prizes" intro={role === "Admin"
      ? "The global list of sponsors that fund tournament prizes."
      : "Sponsors fund the prize pool. Set and distribute the prizes of your tournaments."}>
      {role === "Organizer" && <MyTournamentPrizes />}
      <Catalog name="sponsors" admin={role === "Admin"} desc={role === "Organizer" ? "Choose one when you create a tournament." : undefined} />
    </Page>
  );
}

export function RefereesPage() {
  return (
    <Page title="Referees" intro="Each referee runs matches of one game. Use the certification level to pick referees for the later rounds; assign them from the menu on a match in your tournament's Results tab.">
      <Catalog name="referees" admin={false} />
    </Page>
  );
}
