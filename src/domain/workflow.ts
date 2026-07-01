import { ApprovalStepStatus, DocumentStatus, UserRole } from "@prisma/client";

export type WorkflowAction = "APPROVE" | "REJECT";

export const allowedStatusTransitions: Record<DocumentStatus, DocumentStatus[]> = {
  DRAFT: ["PENDING", "CANCELED"],
  PENDING: ["APPROVED", "REJECTED", "CANCELED"],
  APPROVED: [],
  REJECTED: [],
  CANCELED: []
};

export function assertCanReviewDocument(role: UserRole): void {
  if (role !== "APPROVER" && role !== "ADMIN") {
    throw Object.assign(new Error("Only approver or admin can review documents."), { statusCode: 403 });
  }
}

export function assertTransitionAllowed(from: DocumentStatus, to: DocumentStatus): void {
  if (!allowedStatusTransitions[from].includes(to)) {
    throw Object.assign(new Error(`Invalid workflow transition from ${from} to ${to}.`), { statusCode: 409 });
  }
}

export function getStepStatusFromAction(action: WorkflowAction): ApprovalStepStatus {
  return action === "APPROVE" ? "APPROVED" : "REJECTED";
}
