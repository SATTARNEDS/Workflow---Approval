import { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { assertTransitionAllowed } from "../../domain/workflow.js";
import { NotificationService } from "../notifications/notification.service.js";

const createDocumentInputSchema = z.object({
  title: z.string().trim().min(1).max(240),
  content: z.string().trim().min(1).max(50_000),
  type: z.enum(["PURCHASE_REQUEST", "HR_REQUEST", "GENERAL_REQUEST"]).default("GENERAL_REQUEST"),
  amount: z.coerce.number().nonnegative().optional(),
  vendor: z.string().trim().max(180).optional(),
  reason: z.string().trim().max(5000).optional(),
  departmentId: z.string().uuid().optional(),
  workflowTemplateId: z.string().uuid().optional(),
  approverIds: z.array(z.string().uuid()).max(20).optional(),
  actor: z.object({
    id: z.string().uuid(),
    role: z.enum(["REQUESTER", "APPROVER", "ADMIN"])
  }),
  requestMeta: z.object({
    ipAddress: z.string().max(64).optional(),
    userAgent: z.string().max(512).optional()
  }).optional()
});

const submitDocumentInputSchema = z.object({
  documentId: z.string().uuid(),
  actor: z.object({
    id: z.string().uuid(),
    role: z.enum(["REQUESTER", "APPROVER", "ADMIN"])
  }),
  requestMeta: z.object({
    ipAddress: z.string().max(64).optional(),
    userAgent: z.string().max(512).optional()
  }).optional()
});

const updateDraftInputSchema = createDocumentInputSchema.extend({
  documentId: z.string().uuid()
});

const cancelDocumentInputSchema = submitDocumentInputSchema;

export type CreateDocumentInput = z.infer<typeof createDocumentInputSchema>;
export type SubmitDocumentInput = z.infer<typeof submitDocumentInputSchema>;
export type UpdateDraftInput = z.infer<typeof updateDraftInputSchema>;
export type CancelDocumentInput = z.infer<typeof cancelDocumentInputSchema>;

export class DocumentCommandService {
  constructor(private readonly db: PrismaClient) {}

  async createDraft(input: CreateDocumentInput) {
    const parsedInput = createDocumentInputSchema.parse(input);
    const { title, content, type, amount, vendor, reason, departmentId, workflowTemplateId, approverIds, actor, requestMeta } = parsedInput;

    if (actor.role !== "REQUESTER" && actor.role !== "ADMIN") {
      throw Object.assign(new Error("Only requester or admin can create documents."), { statusCode: 403 });
    }

    return this.db.$transaction(async (tx) => {
      const resolvedApproverIds = await this.resolveApproverIds(tx, {
        approverIds,
        workflowTemplateId,
        documentType: type,
        departmentId,
        amount
      });

      const document = await tx.document.create({
        data: {
          title,
          content,
          type,
          amount,
          vendor,
          reason,
          departmentId,
          workflowTemplateId,
          requesterId: actor.id,
          updatedBy: actor.id,
          approvalSteps: {
            create: resolvedApproverIds.map((approverId, index) => ({
              approverId,
              stepOrder: index + 1,
              updatedBy: actor.id
            }))
          }
        },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      await tx.auditLog.create({
        data: {
          documentId: document.id,
          actorId: actor.id,
          action: "DOCUMENT_CREATED",
          fromStatus: null,
          toStatus: document.status,
          updatedBy: actor.id,
          ipAddress: requestMeta?.ipAddress,
          userAgent: requestMeta?.userAgent,
          metadata: {
            approverCount: resolvedApproverIds.length,
            workflowTemplateId: workflowTemplateId ?? null
          }
        }
      });

      return document;
    });
  }

  async submit(input: SubmitDocumentInput) {
    const parsedInput = submitDocumentInputSchema.parse(input);
    const { documentId, actor, requestMeta } = parsedInput;

    return this.db.$transaction(async (tx) => {
      const document = await tx.document.findUnique({
        where: { id: documentId },
        include: { approvalSteps: true }
      });

      if (!document) {
        throw Object.assign(new Error("Document not found."), { statusCode: 404 });
      }

      if (document.requesterId !== actor.id && actor.role !== "ADMIN") {
        throw Object.assign(new Error("Only the requester or admin can submit this document."), { statusCode: 403 });
      }

      if (document.approvalSteps.length === 0) {
        throw Object.assign(new Error("Document must have at least one approval step."), { statusCode: 409 });
      }

      assertTransitionAllowed(document.status, "PENDING");

      const updatedDocument = await tx.document.update({
        where: { id: documentId },
        data: {
          status: "PENDING",
          updatedBy: actor.id
        },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      const firstWaitingStep = updatedDocument.approvalSteps.find((step) => step.status === "WAITING");
      if (firstWaitingStep) {
        await new NotificationService(tx).queueEmail({
          documentId,
          recipientId: firstWaitingStep.approverId,
          actorId: actor.id,
          subject: `Approval required: ${updatedDocument.title}`,
          body: `A document is waiting for your approval: ${updatedDocument.title}`
        });
      }

      await tx.auditLog.create({
        data: {
          documentId,
          actorId: actor.id,
          action: "DOCUMENT_SUBMITTED",
          fromStatus: document.status,
          toStatus: updatedDocument.status,
          updatedBy: actor.id,
          ipAddress: requestMeta?.ipAddress,
          userAgent: requestMeta?.userAgent,
          metadata: {
            approvalStepCount: document.approvalSteps.length
          }
        }
      });

      return updatedDocument;
    });
  }

  async updateDraft(input: UpdateDraftInput) {
    const parsedInput = updateDraftInputSchema.parse(input);
    const { documentId, title, content, type, amount, vendor, reason, departmentId, workflowTemplateId, approverIds, actor, requestMeta } = parsedInput;

    return this.db.$transaction(async (tx) => {
      const document = await tx.document.findUnique({
        where: { id: documentId },
        include: { approvalSteps: true }
      });

      if (!document) {
        throw Object.assign(new Error("Document not found."), { statusCode: 404 });
      }

      if (document.status !== "DRAFT") {
        throw Object.assign(new Error("Only draft documents can be edited."), { statusCode: 409 });
      }

      if (document.requesterId !== actor.id && actor.role !== "ADMIN") {
        throw Object.assign(new Error("Only the requester or admin can edit this draft."), { statusCode: 403 });
      }

      const resolvedApproverIds = await this.resolveApproverIds(tx, {
        approverIds,
        workflowTemplateId,
        documentType: type,
        departmentId,
        amount
      });

      await tx.approvalStep.deleteMany({ where: { documentId } });

      const updatedDocument = await tx.document.update({
        where: { id: documentId },
        data: {
          title,
          content,
          type,
          amount,
          vendor,
          reason,
          departmentId,
          workflowTemplateId,
          updatedBy: actor.id,
          approvalSteps: {
            create: resolvedApproverIds.map((approverId, index) => ({
              approverId,
              stepOrder: index + 1,
              updatedBy: actor.id
            }))
          }
        },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      await tx.auditLog.create({
        data: {
          documentId,
          actorId: actor.id,
          action: "DOCUMENT_UPDATED",
          fromStatus: document.status,
          toStatus: updatedDocument.status,
          updatedBy: actor.id,
          ipAddress: requestMeta?.ipAddress,
          userAgent: requestMeta?.userAgent,
          metadata: {
            approverCount: resolvedApproverIds.length,
            workflowTemplateId: workflowTemplateId ?? null
          }
        }
      });

      return updatedDocument;
    });
  }

  async cancel(input: CancelDocumentInput) {
    const parsedInput = cancelDocumentInputSchema.parse(input);
    const { documentId, actor, requestMeta } = parsedInput;

    return this.db.$transaction(async (tx) => {
      const document = await tx.document.findUnique({ where: { id: documentId } });

      if (!document) {
        throw Object.assign(new Error("Document not found."), { statusCode: 404 });
      }

      if (document.requesterId !== actor.id && actor.role !== "ADMIN") {
        throw Object.assign(new Error("Only the requester or admin can cancel this document."), { statusCode: 403 });
      }

      assertTransitionAllowed(document.status, "CANCELED");

      const updatedDocument = await tx.document.update({
        where: { id: documentId },
        data: {
          status: "CANCELED",
          updatedBy: actor.id
        },
        include: {
          approvalSteps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      await tx.auditLog.create({
        data: {
          documentId,
          actorId: actor.id,
          action: "DOCUMENT_CANCELED",
          fromStatus: document.status,
          toStatus: updatedDocument.status,
          updatedBy: actor.id,
          ipAddress: requestMeta?.ipAddress,
          userAgent: requestMeta?.userAgent
        }
      });

      return updatedDocument;
    });
  }

  private async resolveApproverIds(
    tx: Prisma.TransactionClient,
    input: {
      approverIds?: string[];
      workflowTemplateId?: string;
      documentType: "PURCHASE_REQUEST" | "HR_REQUEST" | "GENERAL_REQUEST";
      departmentId?: string;
      amount?: number;
    }
  ): Promise<string[]> {
    if (input.workflowTemplateId) {
      const template = await tx.workflowTemplate.findFirst({
        where: {
          id: input.workflowTemplateId,
          isActive: true
        },
        include: {
          steps: {
            orderBy: { stepOrder: "asc" }
          }
        }
      });

      if (!template || template.steps.length === 0) {
        throw Object.assign(new Error("Workflow template not found or has no approvers."), { statusCode: 400 });
      }

      return template.steps.map((step) => step.approverId);
    }

    const approverIds = input.approverIds ?? [];
    const uniqueApproverIds = [...new Set(approverIds)];

    if (uniqueApproverIds.length !== approverIds.length) {
      throw Object.assign(new Error("Duplicate approvers are not allowed."), { statusCode: 400 });
    }

    if (uniqueApproverIds.length === 0) {
      const template = await tx.workflowTemplate.findFirst({
        where: {
          documentType: input.documentType,
          departmentId: input.departmentId,
          isActive: true,
          OR: [
            { minAmount: null, maxAmount: null },
            {
              AND: [
                { OR: [{ minAmount: null }, { minAmount: { lte: input.amount ?? 0 } }] },
                { OR: [{ maxAmount: null }, { maxAmount: { gte: input.amount ?? 0 } }] }
              ]
            }
          ]
        },
        orderBy: { updatedAt: "desc" },
        include: { steps: { orderBy: { stepOrder: "asc" } } }
      });

      if (template?.steps.length) {
        return template.steps.map((step) => step.approverId);
      }
    }

    if (uniqueApproverIds.length === 0) {
      throw Object.assign(new Error("At least one approver or workflow template is required."), { statusCode: 400 });
    }

    const approvers = await tx.user.findMany({
      where: {
        id: { in: uniqueApproverIds },
        role: { in: ["APPROVER", "ADMIN"] },
        isActive: true
      },
      select: { id: true }
    });

    if (approvers.length !== uniqueApproverIds.length) {
      throw Object.assign(new Error("One or more approvers are invalid or inactive."), { statusCode: 400 });
    }

    return uniqueApproverIds;
  }
}
