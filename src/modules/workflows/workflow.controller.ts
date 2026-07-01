import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";

const workflowTemplateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  documentType: z.enum(["PURCHASE_REQUEST", "HR_REQUEST", "GENERAL_REQUEST"]),
  departmentId: z.string().uuid().optional().nullable(),
  minAmount: z.coerce.number().nonnegative().optional().nullable(),
  maxAmount: z.coerce.number().nonnegative().optional().nullable(),
  approverIds: z.array(z.string().uuid()).min(1).max(20),
  isActive: z.boolean().default(true)
});

export async function listDepartments(_req: Request, res: Response): Promise<void> {
  const departments = await prisma.department.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true
    }
  });

  res.status(200).json({ data: departments });
}

export async function listWorkflowTemplates(_req: Request, res: Response): Promise<void> {
  const templates = await prisma.workflowTemplate.findMany({
    where: { isActive: true },
    orderBy: [{ documentType: "asc" }, { name: "asc" }],
    include: {
      department: {
        select: { id: true, name: true, code: true }
      },
      steps: {
        orderBy: { stepOrder: "asc" },
        include: {
          approver: {
            select: { id: true, fullName: true, email: true, role: true }
          }
        }
      }
    }
  });

  res.status(200).json({ data: templates });
}

export async function createWorkflowTemplate(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const parsedInput = workflowTemplateSchema.parse(req.body);
  const template = await prisma.workflowTemplate.create({
    data: {
      name: parsedInput.name,
      documentType: parsedInput.documentType,
      departmentId: parsedInput.departmentId ?? undefined,
      minAmount: parsedInput.minAmount ?? undefined,
      maxAmount: parsedInput.maxAmount ?? undefined,
      isActive: parsedInput.isActive,
      updatedBy: req.user.id,
      steps: {
        create: parsedInput.approverIds.map((approverId, index) => ({
          approverId,
          stepOrder: index + 1,
          updatedBy: req.user?.id
        }))
      }
    },
    include: {
      steps: {
        orderBy: { stepOrder: "asc" }
      }
    }
  });

  res.status(201).json({ data: template });
}

export async function updateWorkflowTemplate(req: Request, res: Response): Promise<void> {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin role is required." });
    return;
  }

  const templateId = req.params.templateId;
  if (!templateId) {
    res.status(400).json({ message: "Missing workflow template id." });
    return;
  }

  const parsedInput = workflowTemplateSchema.parse(req.body);
  const template = await prisma.workflowTemplate.update({
    where: { id: templateId },
    data: {
      name: parsedInput.name,
      documentType: parsedInput.documentType,
      departmentId: parsedInput.departmentId ?? null,
      minAmount: parsedInput.minAmount ?? null,
      maxAmount: parsedInput.maxAmount ?? null,
      isActive: parsedInput.isActive,
      updatedBy: req.user.id,
      steps: {
        deleteMany: {},
        create: parsedInput.approverIds.map((approverId, index) => ({
          approverId,
          stepOrder: index + 1,
          updatedBy: req.user?.id
        }))
      }
    },
    include: {
      steps: {
        orderBy: { stepOrder: "asc" }
      }
    }
  });

  res.status(200).json({ data: template });
}
