import { useEffect, useState } from "react";
import { api } from "../lib/apiClient";

export type Eligibility = { canRegister: boolean; reason: string | null };

/** For team and alliance leaders: whether they can register for each upcoming tournament, and why not.
 *  Checked by the backend with the same rules as the registration itself. */
export function useOpenTournaments(isLeader: boolean) {
  const [eligibility, setEligibility] = useState(
    new Map<number, Eligibility>(),
  );
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!isLeader) return;
    api
      .get<any[]>("/leader/open-tournaments")
      .then((rows) =>
        setEligibility(
          new Map(
            rows.map((t) => [
              t.id,
              { canRegister: t.canRegister, reason: t.reason },
            ]),
          ),
        ),
      )
      .catch(() => setEligibility(new Map()));
  }, [isLeader, version]);

  return { eligibility, reload: () => setVersion((v) => v + 1) };
}
