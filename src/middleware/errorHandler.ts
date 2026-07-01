import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof ZodError) {
    res.status(400).json({
      message: "Invalid request payload.",
      issues: error.issues
    });
    return;
  }

  const statusCode = typeof error === "object" && error !== null && "statusCode" in error
    ? Number((error as { statusCode: unknown }).statusCode)
    : 500;

  const message = error instanceof Error ? error.message : "Internal server error.";
  res.status(Number.isInteger(statusCode) ? statusCode : 500).json({ message });
}
