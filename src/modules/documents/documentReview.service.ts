import { AuditAction, DocumentStatus, PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  assertCanReviewDocument,
  assertTransitionAllowed,
  getStepStatusFromAction,
  type WorkflowAction
} from "../../domain/workflow.js";
import { NotificationService } from "../notifications/notification.service.js";

const reviewInputSchema = z.object({
  documentId: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
  comment: z.string().trim().max(2000).optional(),
  actor: z.object({
    id: z.string().uuid(),
    role: z.enum(["REQUESTER", "APPROVER", "ADMIN"])
  }),
  requestMeta: z.object({
    ipAddress: z.string().max(64).optional(),
    userAgent: z.string().max(512).optional()
  }).optional()
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;

export class DocumentReviewService {
  constructor(private readonly db: PrismaClient) {}

  async review(input: ReviewInput) {
    const parsedInput = reviewInputSchema.parse(input);
    const { documentId, action, actor, comment, requestMeta } = parsedInput;

    assertCanReviewDocument(actor.role);

    return this.db.$transaction(async (tx) => {
      const document = await tx.document.findUnique({
        where: { id: documentId },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      if (!document) {
        throw Object.assign(new Error("Document not found."), { statusCode: 404 });
      }

      if (document.status !== "PENDING") {
        throw Object.assign(new Error("Only pending documents can be reviewed."), { statusCode: 409 });
      }

      const currentStep = document.approvalSteps.find((step) => step.status === "WAITING");

      if (!currentStep) {
        throw Object.assign(new Error("No pending approval step found."), { statusCode: 409 });
      }

      if (actor.role !== "ADMIN" && currentStep.approverId !== actor.id) {
        throw Object.assign(new Error("You are not assigned to the current approval step."), { statusCode: 403 });
      }

      const stepStatus = getStepStatusFromAction(action);

      await tx.approvalStep.update({
        where: { id: currentStep.id },
        data: {
          status: stepStatus,
          comment,
          decidedAt: new Date(),
          updatedBy: actor.id
        }
      });

      const nextWaitingStep = document.approvalSteps.find(
        (step) => step.stepOrder > currentStep.stepOrder && step.status === "WAITING"
      );

      const nextDocumentStatus = this.resolveNextDocumentStatus(action, Boolean(nextWaitingStep));
      if (document.status !== nextDocumentStatus) {
        assertTransitionAllowed(document.status, nextDocumentStatus);
      }

      const updatedDocument = await tx.document.update({
        where: { id: documentId },
        data: {
          status: nextDocumentStatus,
          updatedBy: actor.id
        },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      const notificationService = new NotificationService(tx);
      if (action === "APPROVE" && nextWaitingStep) {
        await notificationService.queueEmail({
          documentId,
          recipientId: nextWaitingStep.approverId,
          actorId: actor.id,
          subject: `Approval required: ${updatedDocument.title}`,
          body: `A document is waiting for your approval: ${updatedDocument.title}`
        });
      }

      if (action === "REJECT" || nextDocumentStatus === "APPROVED") {
        await notificationService.queueEmail({
          documentId,
          recipientId: document.requesterId,
          actorId: actor.id,
          subject: `Document ${nextDocumentStatus.toLowerCase()}: ${updatedDocument.title}`,
          body: `Your document status has changed to ${nextDocumentStatus}: ${updatedDocument.title}`
        });
      }

      await tx.auditLog.create({
        data: {
          documentId,
          actorId: actor.id,
          action: this.resolveAuditAction(action),
          fromStatus: document.status,
          toStatus: nextDocumentStatus,
          updatedBy: actor.id,
          ipAddress: requestMeta?.ipAddress,
          userAgent: requestMeta?.userAgent,
          metadata: {
            approvalStepId: currentStep.id,
            stepOrder: currentStep.stepOrder,
            comment: comment ?? null
          }
        }
      });

      return updatedDocument;
    });
  }

  private resolveNextDocumentStatus(action: WorkflowAction, hasNextWaitingStep: boolean): DocumentStatus {
    if (action === "REJECT") {
      return "REJECTED";
    }

    return hasNextWaitingStep ? "PENDING" : "APPROVED";
  }

  private resolveAuditAction(action: WorkflowAction): AuditAction {
    return action === "APPROVE" ? "DOCUMENT_APPROVED" : "DOCUMENT_REJECTED";
  }
}
