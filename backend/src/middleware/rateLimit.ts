// Slows down password guessing. Counts are kept in memory (one server process).
import { ApiError } from "../lib/errors.js";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const failures = new Map<string, { count: number; until: number }>();

export function checkAttempts(key: string) {
  const entry = failures.get(key);
  if (!entry) return;
  if (entry.until < Date.now()) failures.delete(key);
  else if (entry.count >= MAX_FAILURES) throw new ApiError(429, "Too many failed attempts. Try again in a few minutes.");
}

export function recordFailure(key: string) {
  if (failures.size > 10_000) {
    for (const [k, v] of failures) if (v.until < Date.now()) failures.delete(k);
  }
  const entry = failures.get(key);
  if (entry && entry.until >= Date.now()) entry.count++;
  else failures.set(key, { count: 1, until: Date.now() + WINDOW_MS });
}

export const clearFailures = (key: string) => failures.delete(key);
