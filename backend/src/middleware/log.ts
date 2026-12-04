import type { RequestHandler } from "express";

// one line per request; bodies and headers are never logged (they hold passwords and tokens)
export const requestLog: RequestHandler = (req, res, next) => {
  const started = Date.now();
  res.on("finish", () => {
    const user = (req as any).user?.username ?? "-";
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - started}ms ${user}`);
  });
  next();
};
