import { useState } from "react";
import { api } from "../lib/apiClient";

/** Registers the leader's team (or alliance) for a tournament. Throws the server's message when refused. */
export function useRegisterTournament(onSuccess?: () => void) {
  const [isRegistering, setIsRegistering] = useState(false);

  async function registerTournament(tournamentId: number) {
    setIsRegistering(true);
    try {
      await api.post("/leader/registrations", { tournamentId });
      onSuccess?.();
    } finally {
      setIsRegistering(false);
    }
  }

  return { isRegistering, registerTournament };
}
