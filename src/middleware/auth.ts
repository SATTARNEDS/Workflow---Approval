import type { NextFunction, Request, Response } from "express";
import { verifyAuthToken } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: "REQUESTER" | "APPROVER" | "ADMIN";
      };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.workflow_session;
    const allowDevHeaderAuth = process.env.ALLOW_DEV_HEADER_AUTH === "true";
    const userId = typeof token === "string"
      ? verifyAuthToken(token).sub
      : allowDevHeaderAuth
        ? req.header("x-user-id")
        : undefined;

    if (!userId) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, isActive: true }
    });

    if (!user || !user.isActive) {
      res.status(401).json({ message: "Invalid or inactive user." });
      return;
    }

    req.user = { id: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}
