import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";

const userUpsertSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(200).optional(),
  fullName: z.string().trim().min(1).max(160),
  role: z.enum(["REQUESTER", "APPROVER", "ADMIN"]),
  departmentId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().default(true)
});

export async function getCurrentUser(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      departmentId: true,
      department: {
        select: { id: true, name: true, code: true }
      }
    }
  });

  res.status(200).json({ data: user });
}

export async function listApprovers(_req: Request, res: Response): Promise<void> {
  const approvers = await prisma.user.findMany({
    where: {
      role: { in: ["APPROVER", "ADMIN"] },
      isActive: true
    },
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true
    }
  });

  res.status(200).json({ data: approvers });
}

export async function listUsers(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      departmentId: true,
      isActive: true,
      department: {
        select: { id: true, name: true, code: true }
      }
    }
  });

  res.status(200).json({ data: users });
}

export async function createUser(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const parsedInput = userUpsertSchema.extend({
    password: z.string().min(8).max(200)
  }).parse(req.body);

  const passwordHash = await bcrypt.hash(parsedInput.password, 12);
  const user = await prisma.user.create({
    data: {
      email: parsedInput.email.toLowerCase(),
      passwordHash,
      fullName: parsedInput.fullName,
      role: parsedInput.role,
      departmentId: parsedInput.departmentId ?? undefined,
      isActive: parsedInput.isActive,
      updatedBy: req.user.id
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true
    }
  });

  res.status(201).json({ data: user });
}

export async function updateUser(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const userId = req.params.userId;
  if (!userId) {
    res.status(400).json({ message: "Missing user id." });
    return;
  }

  const parsedInput = userUpsertSchema.parse(req.body);
  const passwordHash = parsedInput.password ? await bcrypt.hash(parsedInput.password, 12) : undefined;

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      email: parsedInput.email.toLowerCase(),
      ...(passwordHash ? { passwordHash } : {}),
      fullName: parsedInput.fullName,
      role: parsedInput.role,
      departmentId: parsedInput.departmentId ?? null,
      isActive: parsedInput.isActive,
      updatedBy: req.user.id
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true
    }
  });

  res.status(200).json({ data: user });
}
