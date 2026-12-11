// Alliances (team leaders): create or join an alliance; the alliance leader manages its teams
import { useState } from "react";
import { api, refreshStoredUser } from "../lib/apiClient";
import {
  AllianceLink, Btn, ConfirmBtn, enc, Field, FormRow, Input, Page, Panel, Select, Show, Tabs, useAction,
  useData, useMe, useTab, type Me,
} from "../lib/pageKit";
import AllianceTeamsTable from "../components/alliances/AllianceTeamsTable";
import AllianceRequestTable from "../components/alliances/AllianceRequestTable";
import AllianceTable from "../components/alliances/AllianceTable";
import AllianceTableOperations from "../components/alliances/AllianceTableOperations";
import { RankWheel, ShareDonut } from "../components/stats/StatCharts";

function NoAlliance({ onChange }: { onChange: () => void }) {
  const act = useAction();
  const alliances = useData<any[]>("/alliances?_end=500&_sort=name");
  const [name, setName] = useState("");
  const [join, setJoin] = useState("");
  const done = () => { onChange(); void refreshStoredUser(); };
  return (
    <div className="pg-grid">
      <Panel title="Found an alliance" desc="Your team becomes the founding team and you become the alliance leader.">
        {act.banner}
        <FormRow onSubmit={() => act.run(() => api.post("/leader/alliances", { alliance: name }), `Alliance ${name} created.`, done)}>
          <Field label="Alliance name" wide><Input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Btn type="submit" kind="primary" disabled={act.busy}>Create alliance</Btn>
        </FormRow>
      </Panel>
      <Panel title="Join an alliance" desc="The alliance leader must accept your team.">
        <FormRow onSubmit={() => act.run(() => api.post("/leader/alliance-requests", { alliance: join }), `Request sent to ${join}.`, done)}>
          <Field label="Alliance" wide>
            <Select placeholder="Choose an alliance" required value={join} onChange={setJoin}
              options={(alliances.data ?? []).map((a) => ({ value: a.name, label: `${a.name} (${a.numberOfTeams} teams)` }))} />
          </Field>
          <Btn type="submit" kind="primary" disabled={act.busy}>Send request</Btn>
        </FormRow>
      </Panel>
    </div>
  );
}

function AllianceRequests({ onChange }: { onChange: () => void }) {
  return (
    <Panel title="Teams asking to join">
      <AllianceRequestTable onChange={onChange} />
    </Panel>
  );
}

function MyAlliance({ me, reloadMe }: { me: Me; reloadMe: () => void }) {
  const act = useAction();
  const alliance = me.alliance!;
  const myTeam = me.team!.name;
  const a = useData<any>(alliance.status === "accepted" ? `/alliances/${enc(alliance.name)}` : null);
  const reload = () => { a.reload(); reloadMe(); };
  const leads = !!me.isAllianceLeader;

  if (alliance.status === "pending") return (
    <Panel title={`Request to join ${alliance.name}`} desc="Waiting for the alliance leader to accept your team.">
      {act.banner}
      <div><Btn kind="danger" disabled={act.busy} onClick={() => act.run(
        () => api.post("/leader/alliance-teams/remove", { team: myTeam }), "Request cancelled.", reload, () => void refreshStoredUser())}>Cancel request</Btn></div>
    </Panel>
  );

  return (
    <Show from={a}>{(d) => (
      <>
        <div className="pg-grid">
          <Panel title={<>Rank of <AllianceLink name={d.name} /></>} desc="Alliance points change with tournament placements.">
            <RankWheel points={d.points} rankName={d.rankName} />
          </Panel>
          <Panel title="Points by team" desc="How much each team brings to the alliance.">
            <ShareDonut center={d.teams.length} sub="teams" items={d.teams.map((t: any) => ({ label: t.name, value: t.points }))} />
          </Panel>
        </div>
        {leads && <AllianceRequests onChange={reload} />}
        <Panel title="Teams in the alliance"
          desc={leads ? "You lead this alliance. Choose which team plays each game on the Matches page (Alliance matches)."
            : `Led by ${d.leader} (${d.leadingTeam}).`}
          actions={!leads && (
            <ConfirmBtn kind="danger" disabled={act.busy} title={`Take ${myTeam} out of ${d.name}?`} confirmLabel="Leave alliance"
              question="Your team leaves the alliance and no longer plays its alliance tournaments."
              onConfirm={() => act.run(() => api.post("/leader/alliance-teams/remove", { team: myTeam }), "Your team left the alliance.", reload, () => void refreshStoredUser())}>
              Leave alliance
            </ConfirmBtn>
          )}>
          {act.banner}
          <AllianceTeamsTable teams={d.teams} leadingTeam={d.leadingTeam} myTeam={myTeam} leads={leads} onChange={reload} />
          {leads && <p className="pg-muted">To leave the alliance yourself, first make another team the leading team.</p>}
        </Panel>
      </>
    )}</Show>
  );
}

function AllAlliances() {
  return (
    <Panel title="All alliances">
      <AllianceTableOperations />
      <AllianceTable />
    </Panel>
  );
}

type Tab = "mine" | "all";

export default function AlliancesPage() {
  const me = useMe();
  const tabs = [{ id: "mine" as Tab, label: "My alliance" }, { id: "all" as Tab, label: "All alliances" }];
  const [tab, setTab] = useTab(tabs);
  return (
    <Page title="Alliances" intro="Teams join together in alliances to play alliance tournaments, one game per team.">
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === "mine" && <Show from={me}>{(m) =>
        !m.isTeamLeader || !m.team ? <Panel><p className="pg-empty">Only team leaders can create or join an alliance for their team.</p></Panel>
          : m.alliance ? <MyAlliance me={m} reloadMe={me.reload} />
          : <NoAlliance onChange={me.reload} />}</Show>}
      {tab === "all" && <AllAlliances />}
    </Page>
  );
}
