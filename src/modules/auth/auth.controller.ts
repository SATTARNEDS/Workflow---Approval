import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { z } from "zod";
import { signAuthToken } from "../../lib/auth.js";
import { prisma } from "../../lib/prisma.js";

const loginSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(200)
});

const isProduction = process.env.NODE_ENV === "production";

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      fullName: true,
      role: true,
      isActive: true
    }
  });

  if (!user || !user.isActive) {
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    res.status(401).json({ message: "Invalid email or password." });
    return;
  }

  const token = signAuthToken({ sub: user.id, role: user.role });

  res.cookie("workflow_session", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 8 * 60 * 60 * 1000,
    path: "/"
  });

  res.status(200).json({
    data: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role
    }
  });
}

export async function logout(_req: Request, res: Response): Promise<void> {
  res.clearCookie("workflow_session", { path: "/" });
  res.status(200).json({ data: { ok: true } });
}
