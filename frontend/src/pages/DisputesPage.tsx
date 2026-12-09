// Disputes: team leaders dispute match results; organizers uphold or reject them
import { Page, Panel, Show, useMe, useUser } from "../lib/pageKit";
import DisputeTable from "../components/disputes/DisputeTable";
import DisputeTableOperations from "../components/disputes/DisputeTableOperations";
import LeaderDisputeTable from "../components/disputes/LeaderDisputeTable";

export default function DisputesPage() {
  const user = useUser();
  const me = useMe();
  const organizer = user?.role === "Organizer";
  return (
    <Page title="Disputes" intro={organizer
      ? "Review result disputes from team leaders and decide whether the result stands."
      : "Challenge a match result your team played. The organizer reviews every dispute."}>
      {organizer ? (
        <Panel title="Disputes on my tournaments" desc="Upholding a dispute swaps the match winner; rejecting keeps the result.">
          <DisputeTableOperations />
          <DisputeTable />
        </Panel>
      ) : (
        <Show from={me}>{(m) => m.isTeamLeader ? (
          <Panel title="My disputes" desc="A result can be disputed once, until the next round is played or the prizes are distributed.">
            <LeaderDisputeTable />
          </Panel>
        ) : <Panel><p className="pg-empty">Only team leaders can file disputes.</p></Panel>}</Show>
      )}
    </Page>
  );
}
