import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const rateLimitStore = new Map<string, RateLimitEntry>();
const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
const maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? 120);

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const requestId = req.header("x-request-id") || randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  next();
}

export function apiNoStore(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("cache-control", "no-store, max-age=0");
  res.setHeader("pragma", "no-cache");
  next();
}

export function requireJsonBody(req: Request, res: Response, next: NextFunction): void {
  if (["POST", "PUT", "PATCH"].includes(req.method) && !req.is("application/json") && !req.is("multipart/form-data")) {
    res.status(415).json({ message: "Content-Type must be application/json." });
    return;
  }

  next();
}

export function apiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const key = `${req.ip}:${req.user?.id ?? "anonymous"}`;
  const current = rateLimitStore.get(key);

  if (!current || current.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  current.count += 1;
  if (current.count > maxRequests) {
    res.setHeader("retry-after", Math.ceil((current.resetAt - now) / 1000));
    res.status(429).json({ message: "Too many requests. Please try again later." });
    return;
  }

  next();
}
