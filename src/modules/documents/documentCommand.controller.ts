import type { Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";
import { DocumentCommandService } from "./documentCommand.service.js";

const commandService = new DocumentCommandService(prisma);

export async function createDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const document = await commandService.createDraft({
    title: req.body.title,
    content: req.body.content,
    type: req.body.type,
    amount: req.body.amount,
    vendor: req.body.vendor,
    reason: req.body.reason,
    departmentId: req.body.departmentId,
    workflowTemplateId: req.body.workflowTemplateId,
    approverIds: req.body.approverIds,
    actor: req.user,
    requestMeta: {
      ipAddress: req.ip,
      userAgent: req.header("user-agent")
    }
  });

  res.status(201).json({ data: document });
}

export async function updateDraftDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  const document = await commandService.updateDraft({
    documentId,
    title: req.body.title,
    content: req.body.content,
    type: req.body.type,
    amount: req.body.amount,
    vendor: req.body.vendor,
    reason: req.body.reason,
    departmentId: req.body.departmentId,
    workflowTemplateId: req.body.workflowTemplateId,
    approverIds: req.body.approverIds,
    actor: req.user,
    requestMeta: {
      ipAddress: req.ip,
      userAgent: req.header("user-agent")
    }
  });

  res.status(200).json({ data: document });
}

export async function submitDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  const document = await commandService.submit({
    documentId,
    actor: req.user,
    requestMeta: {
      ipAddress: req.ip,
      userAgent: req.header("user-agent")
    }
  });

  res.status(200).json({ data: document });
}

export async function cancelDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  const document = await commandService.cancel({
    documentId,
    actor: req.user,
    requestMeta: {
      ipAddress: req.ip,
      userAgent: req.header("user-agent")
    }
  });

  res.status(200).json({ data: document });
}
