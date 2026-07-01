import { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";

const actorSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(["REQUESTER", "APPROVER", "ADMIN"])
});

export type QueryActor = z.infer<typeof actorSchema>;

const documentListInputSchema = z.object({
  actor: actorSchema
});

const documentDetailInputSchema = z.object({
  documentId: z.string().uuid(),
  actor: actorSchema
});

export type DocumentListInput = z.infer<typeof documentListInputSchema>;
export type DocumentDetailInput = z.infer<typeof documentDetailInputSchema>;

export class DocumentQueryService {
  constructor(private readonly db: PrismaClient) {}

  async listDocuments(input: DocumentListInput) {
    const { actor } = documentListInputSchema.parse(input);
    const where = this.buildDocumentVisibilityFilter(actor);

    return this.db.document.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: {
        requester: {
          select: { id: true, fullName: true, email: true }
        },
        approvalSteps: {
          orderBy: { stepOrder: "asc" },
          include: {
            approver: {
              select: { id: true, fullName: true, email: true }
            }
          }
        }
      }
    });
  }

  async getDocument(input: DocumentDetailInput) {
    const { documentId, actor } = documentDetailInputSchema.parse(input);

    const document = await this.db.document.findFirst({
      where: {
        id: documentId,
        ...this.buildDocumentVisibilityFilter(actor)
      },
      include: {
        requester: {
          select: { id: true, fullName: true, email: true }
        },
        approvalSteps: {
          orderBy: { stepOrder: "asc" },
          include: {
            approver: {
              select: { id: true, fullName: true, email: true }
            }
          }
        },
        auditLogs: {
          orderBy: { createdAt: "desc" },
          include: {
            actor: {
              select: { id: true, fullName: true, email: true }
            }
          }
        }
      }
    });

    if (!document) {
      throw Object.assign(new Error("Document not found."), { statusCode: 404 });
    }

    return document;
  }

  private buildDocumentVisibilityFilter(actor: QueryActor): Prisma.DocumentWhereInput {
    if (actor.role === "ADMIN") {
      return {};
    }

    if (actor.role === "REQUESTER") {
      return { requesterId: actor.id };
    }

    return {
      approvalSteps: {
        some: {
          approverId: actor.id
        }
      }
    };
  }
}
