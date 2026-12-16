import { ApiError } from "./errors.js";

/** A rule turns raw input into a clean value, or throws with the reason. */
export type Rule<T> = ((value: unknown) => T) & { isOptional?: boolean };

const fail = (reason: string): never => {
  throw new Error(reason);
};

export const str = (max = 255, min = 1): Rule<string> => (v) => {
  if (typeof v !== "string") return fail("must be text");
  const s = v.trim();
  if (s.length < min) return fail(min === 1 ? "is required" : `must be at least ${min} characters`);
  if (s.length > max) return fail(`must be at most ${max} characters`);
  return s;
};

export const username: Rule<string> = (v) => {
  const s = str(50, 3)(v);
  if (!/^[A-Za-z0-9_.-]+$/.test(s)) return fail("may only contain letters, digits, _ . and -");
  // deleted accounts are renamed Deleted_Account_<n>
  return /^deleted_account_/i.test(s) ? fail("may not start with Deleted_Account_ (kept for deleted accounts)") : s;
};

export const email: Rule<string> = (v) => {
  const s = str(255)(v);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : fail("must be an email address");
};

// a password being checked (login, current password): any non-empty text, not trimmed
export const secret: Rule<string> = (v) => {
  if (typeof v !== "string" || v === "") return fail("is required");
  return v.length <= 200 ? v : fail("is too long");
};

// a new password: not trimmed; bcrypt ignores everything after 72 bytes
export const password: Rule<string> = (v) => {
  if (typeof v !== "string" || v.length < 8) return fail("must be at least 8 characters");
  return Buffer.byteLength(v) <= 72 ? v : fail("must be at most 72 bytes");
};

export const int = (min = 1, max = 2147483647): Rule<number> => (v) => {
  const n = typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n)) return fail("must be a whole number");
  return n >= min && n <= max ? n : fail(`must be between ${min} and ${max}`);
};

export const bool: Rule<boolean> = (v) => (typeof v === "boolean" ? v : fail("must be true or false"));

export const oneOf = <T extends string>(...values: T[]): Rule<T> => (v) =>
  values.includes(v as T) ? (v as T) : fail(`must be one of: ${values.join(", ")}`);

export const date: Rule<string> = (v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return fail("must be a date (YYYY-MM-DD)");
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : fail("is not a real date");
};

// Times are stored in UTC. A value without an offset is taken to be UTC already.
export const dateTime: Rule<string> = (v) => {
  if (typeof v !== "string") return fail("must be a date and time");
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:\d{2})?)?$/.exec(v);
  if (!m) return fail("must look like 2027-01-31T18:00:00Z");
  date(m[1]);
  const d = new Date(`${m[1]}T${m[2] ?? "00:00"}${m[3] ?? "Z"}`);
  return Number.isNaN(d.getTime()) ? fail("is not a real time") : d.toISOString().replace("Z", "");
};

export const array = <T>(item: Rule<T>, min = 1, max = 100): Rule<T[]> => (v) => {
  if (!Array.isArray(v)) return fail("must be a list");
  if (v.length < min || v.length > max) return fail(`must have ${min} to ${max} items`);
  return v.map(item);
};

export const optional = <T>(rule: Rule<T>): Rule<T | undefined> => {
  const r: Rule<T | undefined> = (v) => (v === undefined || v === null || v === "" ? undefined : rule(v));
  r.isOptional = true;
  return r;
};

type Shape = Record<string, Rule<unknown>>;
export type Parsed<S extends Shape> = { [K in keyof S]: ReturnType<S[K]> };

/** Checks every field of the schema; unknown fields are dropped. */
export function parse<S extends Shape>(schema: S, input: unknown): Parsed<S> {
  if (input !== undefined && (typeof input !== "object" || input === null || Array.isArray(input))) {
    throw new ApiError(400, "The request body must be an object");
  }
  const source = (input ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const problems: string[] = [];
  for (const [name, rule] of Object.entries(schema)) {
    const value = Object.hasOwn(source, name) ? source[name] : undefined;
    if (value === undefined && !rule.isOptional) {
      problems.push(`${name} is required`);
      continue;
    }
    try {
      out[name] = rule(value);
    } catch (e: any) {
      problems.push(`${name} ${e.message}`);
    }
  }
  if (problems.length) throw new ApiError(400, problems.join("; "));
  return out as Parsed<S>;
}

/** A single path parameter checked by a rule (a whole number by default). */
export function pathId(value: unknown): number;
export function pathId<T>(value: unknown, rule: Rule<T>): T;
export function pathId(value: unknown, rule: Rule<unknown> = int()) {
  return parse({ id: rule }, { id: value }).id;
}
