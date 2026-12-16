// Tournaments: browse for everyone; register and track registrations for leaders; create and review for organizers
import TournamentTable from "../components/tournaments/TournamentTable";
import TournamentTableOperations from "../components/tournaments/TournamentTableOperations";
import { Page, Panel, Tabs, useMe, useTab, useUser } from "../lib/pageKit";
import MyRegistrationTable from "../components/tournaments/MyRegistrationTable";
import MyTournamentTable from "../components/tournaments/MyTournamentTable";
import MyTournamentTableOperations from "../components/tournaments/MyTournamentTableOperations";
import { CreateTournament, RegistrationReview } from "./organizerTools";

// kept here too so other pages can keep importing them from "./TournamentPage"
export { RegisterCell, useEligibility, useRegister } from "../components/tournaments/RegisterCell";

function BrowseTournaments() {
  return (
    <Panel title="All tournaments" desc="Use the menu on a row to see the details or to register.">
      <TournamentTableOperations />
      <TournamentTable />
    </Panel>
  );
}

/** The leader's registrations, with withdraw while still allowed. */
export function MyRegistrations() {
  return (
    <Panel title="My registrations" desc="Tournaments your team or alliance asked to enter. You can withdraw until the bracket is drawn. Your team can dispute one result it lost in each tournament; the dispute is used even if it is upheld.">
      <MyRegistrationTable />
    </Panel>
  );
}

function MyTournaments() {
  return (
    <Panel title="My tournaments" desc="Use the menu on a tournament to manage its bracket, results, standings and prizes.">
      <MyTournamentTableOperations />
      <MyTournamentTable />
    </Panel>
  );
}

type Tab = "browse" | "registrations" | "mine" | "review" | "create";

export default function TournamentsPage() {
  const user = useUser();
  const me = useMe();
  const organizer = user?.role === "Organizer";
  const leader = !!(me.data?.isTeamLeader || me.data?.isAllianceLeader);
  const tabs = [
    { id: "browse" as Tab, label: "Browse" },
    { id: "registrations" as Tab, label: "My registrations", hidden: !leader },
    { id: "mine" as Tab, label: "My tournaments", hidden: !organizer },
    { id: "review" as Tab, label: "Registrations to review", hidden: !organizer },
    { id: "create" as Tab, label: "New tournament", hidden: !organizer },
  ];
  const [tab, setTab] = useTab(tabs, organizer ? "mine" : "browse");

  const intro = organizer
    ? "Create tournaments, approve the teams that register, and run them to the final."
    : leader
      ? "Find a tournament and register your team or alliance. The organizer approves each registration."
      : "Browse tournaments. Your team leader registers the team.";

  return (
    <Page title="Tournaments" intro={intro}>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === "browse" && <BrowseTournaments />}
      {tab === "registrations" && <MyRegistrations />}
      {tab === "mine" && <MyTournaments />}
      {tab === "review" && <RegistrationReview />}
      {tab === "create" && <CreateTournament onCreated={() => setTab("mine")} />}
    </Page>
  );
}
