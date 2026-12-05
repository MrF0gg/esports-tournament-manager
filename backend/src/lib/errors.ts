import type { NextFunction, Request, RequestHandler, Response } from "express";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Wraps an async handler so that anything it throws reaches the error handler. */
export const handle = (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try {
      const body = await fn(req, res);
      if (!res.headersSent) res.json(body ?? { ok: true });
    } catch (e) {
      next(e);
    }
  };

// Messages raised by our own procedures and triggers (SQLSTATE P0001) are safe to show.
const forbidden = /does not organize|is not an administrator|is not a team leader|must lead a team|is not a member of a team led by|Only a leader|Only an alliance leader|cannot remove .* from an alliance/;
// "closed or does not exist" is a conflict, not a missing record
const missing = /(?<!or the tournament )does not exist/;

// Database errors raised by constraints get a readable message instead of the raw one.
const byCode: Record<string, [number, string]> = {
  "23505": [409, "It already exists"],
  "23503": [409, "It refers to something that does not exist, or is still used elsewhere"],
  "23514": [400, "A value is not allowed"],
  "23502": [400, "A required value is missing"],
  "22001": [400, "A value is too long"],
  "22003": [400, "A number is out of range"],
  "22007": [400, "A date or time is invalid"],
  "22008": [400, "A date or time is out of range"],
  "22P02": [400, "A value has the wrong format"],
  "40001": [409, "The data changed at the same time, please retry"],
  "40P01": [409, "The data changed at the same time, please retry"],
};

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  let status = 500;
  let message = "Internal server error";
  if (err instanceof ApiError) {
    ({ status, message } = err);
  } else if (err?.type === "entity.parse.failed") {
    [status, message] = [400, "The request body is not valid JSON"];
  } else if (err?.type === "entity.too.large") {
    [status, message] = [413, "The request body is too large"];
  } else if (err?.code === "P0001") {
    status = forbidden.test(err.message) ? 403 : missing.test(err.message) ? 404 : 409;
    message = err.message;
  } else if (byCode[err?.code]) {
    [status, message] = byCode[err.code];
  }
  if (status === 500) console.error(`${req.method} ${req.path}`, err);
  res.status(status).json({ error: message });
}
