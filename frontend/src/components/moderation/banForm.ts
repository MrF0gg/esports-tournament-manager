import type { FormField } from "../ui/FormModal";

/** "2026-12-10T14:30" in local time, `days` from now */
export const localDateTime = (days = 0) => {
  const d = new Date(Date.now() + days * 86400000);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Fields of the ban form; `withUsername` adds the player field. Each has a starting value in `initial`. */
export const banFields = (withUsername: boolean): (FormField & { initial?: string })[] => [
  ...(withUsername ? [{ name: "username", label: "Player username", required: true }] : []),
  { name: "start", label: "From", type: "datetime-local", required: true, initial: localDateTime(0) },
  { name: "end", label: "Until", type: "datetime-local", required: true, initial: localDateTime(7) },
];

/** Local date-times become UTC for the API. */
export const toBanBody = (v: Record<string, any>) => ({
  username: v.username,
  start: new Date(v.start).toISOString(),
  end: new Date(v.end).toISOString(),
});
