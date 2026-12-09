// Register button / reason, used by the Dashboard and the tournament details page
import { api } from "../../lib/apiClient";
import { Btn, Pill, useAction, useData, type Me } from "../../lib/pageKit";

/** For leaders: which upcoming tournaments they can register for, and why not (checked by the backend). */
export function useEligibility(me: Me | undefined) {
  const leader = !!(me?.isTeamLeader || me?.isAllianceLeader);
  const open = useData<any[]>(leader ? "/leader/open-tournaments" : null);
  const byId = new Map<number, { canRegister: boolean; reason: string | null }>(
    (open.data ?? []).map((t) => [t.id, t]),
  );
  return { leader, open, byId, reload: open.reload };
}

export function useRegister(after: () => void) {
  const act = useAction();
  const register = (t: any) =>
    act.run(
      () => api.post("/leader/registrations", { tournamentId: t.id }),
      `Registration for ${t.tournamentName} sent. The organizer will approve or reject it.`,
      after,
    );
  return { ...act, register };
}

/** Register button when allowed; otherwise the reason, so nothing is offered that would be refused. */
export function RegisterCell({
  t,
  elig,
  reg,
}: {
  t: any;
  elig: ReturnType<typeof useEligibility>;
  reg: ReturnType<typeof useRegister>;
}) {
  if (!elig.leader || t.status !== "upcoming") return null;
  const e = elig.byId.get(t.id);
  if (!e) return null;
  return e.canRegister ? (
    <Btn
      small
      kind="primary"
      disabled={reg.busy}
      onClick={() => reg.register(t)}
    >
      Register
    </Btn>
  ) : (
    <Pill tone={e.reason === "Already registered" ? "info" : undefined}>
      {e.reason}
    </Pill>
  );
}
