import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";

export type AuthTokenPayload = {
  sub: string;
  role: "REQUESTER" | "APPROVER" | "ADMIN";
};

const jwtSecret = process.env.JWT_SECRET || "change-this-secret-before-production";
const expiresIn = (process.env.JWT_EXPIRES_IN || "8h") as SignOptions["expiresIn"];

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, jwtSecret, {
    expiresIn,
    issuer: "workflow-approval"
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const payload = jwt.verify(token, jwtSecret, {
    issuer: "workflow-approval"
  });

  if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.role !== "string") {
    throw new Error("Invalid authentication token.");
  }

  if (!["REQUESTER", "APPROVER", "ADMIN"].includes(payload.role)) {
    throw new Error("Invalid authentication role.");
  }

  return {
    sub: payload.sub,
    role: payload.role as AuthTokenPayload["role"]
  };
}
