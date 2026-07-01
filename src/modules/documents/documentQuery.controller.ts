import type { Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";
import { DocumentQueryService } from "./documentQuery.service.js";

const queryService = new DocumentQueryService(prisma);

export async function listDocuments(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documents = await queryService.listDocuments({ actor: req.user });
  res.status(200).json({ data: documents });
}

export async function getDocument(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized." });
    return;
  }

  const documentId = req.params.documentId;
  if (!documentId) {
    res.status(400).json({ message: "Missing document id." });
    return;
  }

  const document = await queryService.getDocument({ documentId, actor: req.user });
  res.status(200).json({ data: document });
}
