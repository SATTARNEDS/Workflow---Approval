import type { Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";

export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const auditLogs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      actor: {
        select: { id: true, fullName: true, email: true }
      },
      document: {
        select: { id: true, title: true, status: true }
      }
    }
  });

  res.status(200).json({ data: auditLogs });
}
